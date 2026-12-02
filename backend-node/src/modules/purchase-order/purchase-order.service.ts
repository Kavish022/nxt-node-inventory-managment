import { Prisma, PurchaseOrderStatus } from "@prisma/client";
import { prisma } from "../../config/db";
import { Permissions } from "../../constants/permissions";
import {
  BadRequestError,
  NotFoundError,
  UnprocessableEntityError,
} from "../../utils/apiError";
import { buildDocumentNumber } from "../../utils/identifiers";
import { buildPagination } from "../../utils/pagination";
import { toDecimal } from "../../utils/stockMath";
import { InventoryService } from "../inventory/inventory.service";
import { NotificationService } from "../notification/notification.service";
import { PurchaseOrderRepository } from "./purchase-order.repository";
import {
  inventoryTransaction,
  afterInventoryCommit,
  lockRow,
} from "../../utils/inventoryTransaction";
import { broadcastOrderStatus } from "../../socket";
import {
  checkItems,
  checkOrderReferences,
  orderLines,
  orderTotals,
} from "../orders/order-rules";

interface OrderItemInput {
  productId: number;
  quantity: number;
  unitPrice: number;
  taxRate?: number;
  discountAmount?: number;
}

export class PurchaseOrderService {
  static async list(query: {
    page: number;
    limit: number;
    search?: string;
    status?: PurchaseOrderStatus;
  }) {
    const where: Prisma.PurchaseOrderWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.search
        ? {
            OR: [
              { orderNumber: { contains: query.search } },
              { supplier: { name: { contains: query.search } } },
            ],
          }
        : {}),
    };

    const { items, totalItems } =
      await PurchaseOrderRepository.findManyPaginated(
        where,
        query.page,
        query.limit,
      );
    return buildPagination(items, query.page, query.limit, totalItems);
  }

  static async getById(id: number, tx: Prisma.TransactionClient = prisma) {
    if (tx !== prisma) await lockRow(tx, "purchase_orders", id);
    const order = await PurchaseOrderRepository.findById(id, tx);
    if (!order) {
      throw new NotFoundError("Purchase order not found");
    }
    const activity = await tx.auditLog.findMany({
      where: { entityType: "purchase-orders", entityId: String(id) },
      include: { user: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return { ...order, activity };
  }

  static totals = orderTotals;

  static async create(input: {
    supplierId: number;
    warehouseId: number;
    notes?: string;
    items: OrderItemInput[];
    createdById: number;
  }) {
    if (input.items.length === 0) {
      throw new BadRequestError("A purchase order requires at least one item");
    }

    checkItems(input.items);
    const lines = orderLines(input.items);
    const totals = PurchaseOrderService.totals(input.items);

    return inventoryTransaction(async (tx) => {
      await checkOrderReferences(tx, input, { supplierId: input.supplierId });
      const created = await PurchaseOrderRepository.create(
        {
          orderNumber: buildDocumentNumber("PO"),
          supplier: { connect: { id: input.supplierId } },
          warehouse: { connect: { id: input.warehouseId } },
          notes: input.notes,
          createdBy: { connect: { id: input.createdById } },
          ...totals,
          items: { create: lines },
        },
        tx,
      );
      afterInventoryCommit(tx, () =>
        broadcastOrderStatus({ type: "PURCHASE", ...created }),
      );
      return created;
    });
  }

  static async update(
    id: number,
    input: {
      supplierId: number;
      warehouseId: number;
      notes?: string;
      items: import("../orders/order-rules").OrderItemInput[];
    },
  ) {
    const lines = orderLines(input.items);
    return inventoryTransaction(async (tx) => {
      const order = await this.getById(id, tx);
      if (order.status !== "DRAFT")
        throw new UnprocessableEntityError(
          "Only draft purchase orders can be edited",
        );
      await checkOrderReferences(tx, input, { supplierId: input.supplierId });
      await tx.purchaseOrderItem.deleteMany({ where: { purchaseOrderId: id } });
      const updated = await tx.purchaseOrder.update({
        where: { id },
        data: {
          supplierId: input.supplierId,
          warehouseId: input.warehouseId,
          notes: input.notes,
          ...this.totals(input.items),
          items: { create: lines },
        },
      });
      afterInventoryCommit(tx, () =>
        broadcastOrderStatus({ type: "PURCHASE", ...updated }),
      );
      return updated;
    });
  }

  static async transition(id: number, action: "submit" | "approve" | "cancel") {
    return inventoryTransaction(async (tx) => {
      const order = await this.getById(id, tx);
      const allowed =
        action === "submit"
          ? ["DRAFT"]
          : action === "approve"
            ? ["PENDING_APPROVAL"]
            : ["DRAFT", "PENDING_APPROVAL", "APPROVED", "PARTIALLY_RECEIVED"];
      if (!allowed.includes(order.status))
        throw new UnprocessableEntityError(
          `Cannot ${action} this purchase order in its current status`,
        );
      const status =
        action === "submit"
          ? "PENDING_APPROVAL"
          : action === "approve"
            ? "APPROVED"
            : "CANCELLED";
      const updated = await PurchaseOrderRepository.updateStatus(
        id,
        status,
        {
          ...(action === "approve" ? { approvedAt: new Date() } : {}),
          ...(action === "cancel" ? { cancelledAt: new Date() } : {}),
        },
        tx,
      );
      await NotificationService.notifyUsersWithPermission(
        action === "submit"
          ? Permissions.PURCHASE_ORDERS_APPROVE
          : Permissions.PURCHASE_ORDERS_READ,
        {
          eventType: "PURCHASE_ORDER_APPROVAL",
          title: `Purchase order ${status.toLowerCase().replaceAll("_", " ")}`,
          message: order.orderNumber,
          payload: { purchaseOrderId: id },
        },
        tx,
      );
      afterInventoryCommit(tx, () =>
        broadcastOrderStatus({ type: "PURCHASE", ...updated }),
      );
      return updated;
    });
  }
  static submit(id: number) {
    return this.transition(id, "submit");
  }
  static approve(id: number) {
    return this.transition(id, "approve");
  }
  static cancel(id: number) {
    return this.transition(id, "cancel");
  }

  static async receive(
    id: number,
    input: {
      items: Array<{ productId: number; quantity: number }>;
      notes?: string;
      createdById: number;
    },
  ) {
    checkItems(input.items);
    return inventoryTransaction(async (tx) => {
      const order = await PurchaseOrderService.getById(id, tx);
      if (!["APPROVED", "PARTIALLY_RECEIVED"].includes(order.status)) {
        throw new UnprocessableEntityError(
          "Goods can only be received against approved purchase orders",
        );
      }

      const receipt = await PurchaseOrderRepository.createGoodsReceipt(
        {
          receiptNumber: buildDocumentNumber("GRN"),
          purchaseOrder: { connect: { id } },
          warehouse: { connect: { id: order.warehouseId } },
          notes: input.notes,
          createdById: input.createdById,
          items: {
            create: input.items.map((item) => ({
              productId: item.productId,
              quantity: toDecimal(item.quantity),
            })),
          },
        },
        tx,
      );

      for (const incoming of input.items) {
        const line = order.items.find(
          (item) => item.productId === incoming.productId,
        );
        if (!line) {
          throw new BadRequestError(
            `Product ${incoming.productId} is not on this purchase order`,
          );
        }

        const remaining = line.quantity.minus(line.receivedQty);
        if (toDecimal(incoming.quantity).greaterThan(remaining)) {
          throw new UnprocessableEntityError(
            `Cannot receive more than outstanding quantity for product ${line.product.name}`,
          );
        }

        await PurchaseOrderRepository.updateOrderItemReceivedQty(
          line.id,
          line.receivedQty.plus(incoming.quantity),
          tx,
        );

        await InventoryService.applyMovement(
          {
            type: "PURCHASE_RECEIPT",
            productId: incoming.productId,
            warehouseId: order.warehouseId,
            quantityDelta: incoming.quantity,
            unitCost: line.unitPrice,
            referenceType: "GOODS_RECEIPT",
            referenceId: receipt.id,
            createdById: input.createdById,
          },
          tx,
        );
      }

      const refreshed = await PurchaseOrderRepository.findOrderItems(id, tx);
      const fullyReceived = refreshed.every((item) =>
        item.receivedQty.greaterThanOrEqualTo(item.quantity),
      );

      await PurchaseOrderRepository.updateStatus(
        id,
        fullyReceived ? "RECEIVED" : "PARTIALLY_RECEIVED",
        {},
        tx,
      );

      const updated = await PurchaseOrderRepository.findById(id, tx);
      await NotificationService.notifyUsersWithPermission(
        Permissions.PURCHASE_ORDERS_READ,
        {
          eventType: "PURCHASE_ORDER_RECEIVED",
          title: "Goods received",
          message: order.orderNumber,
          payload: { purchaseOrderId: id },
        },
        tx,
      );
      afterInventoryCommit(tx, () =>
        broadcastOrderStatus({ type: "PURCHASE", ...updated! }),
      );
      return receipt;
    });
  }
}
