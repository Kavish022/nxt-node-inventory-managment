import { Prisma, SalesOrderStatus } from "@prisma/client";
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
import { PurchaseOrderService } from "../purchase-order/purchase-order.service";
import { SalesOrderRepository } from "./sales-order.repository";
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
  validateReturn,
} from "../orders/order-rules";

interface OrderItemInput {
  productId: number;
  quantity: number;
  unitPrice: number;
  taxRate?: number;
  discountAmount?: number;
}

export class SalesOrderService {
  static async list(query: {
    page: number;
    limit: number;
    search?: string;
    status?: SalesOrderStatus;
  }) {
    const where: Prisma.SalesOrderWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.search
        ? {
            OR: [
              { orderNumber: { contains: query.search } },
              { customer: { name: { contains: query.search } } },
            ],
          }
        : {}),
    };

    const { items, totalItems } = await SalesOrderRepository.findManyPaginated(
      where,
      query.page,
      query.limit,
    );
    return buildPagination(items, query.page, query.limit, totalItems);
  }

  static async getById(id: number, tx: Prisma.TransactionClient = prisma) {
    if (tx !== prisma) await lockRow(tx, "sales_orders", id);
    const order = await SalesOrderRepository.findById(id, tx);
    if (!order) {
      throw new NotFoundError("Sales order not found");
    }
    const activity = await tx.auditLog.findMany({
      where: { entityType: "sales-orders", entityId: String(id) },
      include: { user: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return { ...order, activity };
  }

  static async create(input: {
    customerId: number;
    warehouseId: number;
    notes?: string;
    items: OrderItemInput[];
    createdById: number;
  }) {
    if (input.items.length === 0) {
      throw new BadRequestError("A sales order requires at least one item");
    }

    checkItems(input.items);
    const lines = orderLines(input.items);
    const totals = PurchaseOrderService.totals(input.items);

    return inventoryTransaction(async (tx) => {
      await checkOrderReferences(tx, input, { customerId: input.customerId });
      const created = await SalesOrderRepository.create(
        {
          orderNumber: buildDocumentNumber("SO"),
          customer: { connect: { id: input.customerId } },
          warehouse: { connect: { id: input.warehouseId } },
          notes: input.notes,
          createdBy: { connect: { id: input.createdById } },
          ...totals,
          items: { create: lines },
        },
        tx,
      );
      afterInventoryCommit(tx, () =>
        broadcastOrderStatus({ type: "SALES", ...created }),
      );
      return created;
    });
  }

  static async update(
    id: number,
    input: {
      customerId: number;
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
          "Only draft sales orders can be edited",
        );
      await checkOrderReferences(tx, input, { customerId: input.customerId });
      await tx.salesOrderItem.deleteMany({ where: { salesOrderId: id } });
      const updated = await tx.salesOrder.update({
        where: { id },
        data: {
          customerId: input.customerId,
          warehouseId: input.warehouseId,
          notes: input.notes,
          ...PurchaseOrderService.totals(input.items),
          items: { create: lines },
        },
      });
      afterInventoryCommit(tx, () =>
        broadcastOrderStatus({ type: "SALES", ...updated }),
      );
      return updated;
    });
  }
  static async confirm(id: number) {
    return inventoryTransaction(async (tx) => {
      const order = await this.getById(id, tx);
      if (order.status !== "DRAFT")
        throw new UnprocessableEntityError(
          "Only draft sales orders can be confirmed",
        );
      const updated = await SalesOrderRepository.updateStatus(
        id,
        "CONFIRMED",
        tx,
      );
      afterInventoryCommit(tx, () =>
        broadcastOrderStatus({ type: "SALES", ...updated }),
      );
      return updated;
    });
  }
  static async reserve(id: number, createdById?: number) {
    return inventoryTransaction(async (tx) => {
      const order = await this.getById(id, tx);
      if (
        !["CONFIRMED", "PARTIALLY_FULFILLED", "RESERVED"].includes(order.status)
      )
        throw new UnprocessableEntityError(
          "Only confirmed sales orders can reserve stock",
        );
      for (const line of order.items) {
        const remaining = line.quantity
          .minus(line.fulfilledQty)
          .minus(line.reservedQty);
        if (remaining.lessThanOrEqualTo(0)) continue;
        await InventoryService.applyMovement(
          {
            type: "RESERVATION",
            productId: line.productId,
            warehouseId: order.warehouseId,
            quantityDelta: 0,
            reservedDelta: remaining,
            referenceType: "SALES_ORDER",
            referenceId: id,
            createdById,
          },
          tx,
        );
        await SalesOrderRepository.updateItemReservedQty(
          line.id,
          line.reservedQty.plus(remaining),
          tx,
        );
      }
      const updated = await SalesOrderRepository.updateStatus(
        id,
        order.items.some((line) => line.fulfilledQty.greaterThan(0))
          ? "PARTIALLY_FULFILLED"
          : "RESERVED",
        tx,
      );
      afterInventoryCommit(tx, () =>
        broadcastOrderStatus({ type: "SALES", ...updated }),
      );
      return updated;
    });
  }
  static async cancel(id: number, createdById: number) {
    return inventoryTransaction(async (tx) => {
      const order = await this.getById(id, tx);
      if (
        !["DRAFT", "CONFIRMED", "RESERVED"].includes(order.status) ||
        order.items.some((line) => line.fulfilledQty.greaterThan(0))
      ) {
        throw new UnprocessableEntityError(
          "Only orders with no dispatched goods can be cancelled",
        );
      }
      for (const line of order.items) {
        if (line.reservedQty.lessThanOrEqualTo(0)) continue;
        await InventoryService.applyMovement(
          {
            type: "RELEASE",
            productId: line.productId,
            warehouseId: order.warehouseId,
            quantityDelta: 0,
            reservedDelta: line.reservedQty.negated(),
            referenceType: "SALES_ORDER",
            referenceId: id,
            createdById,
          },
          tx,
        );
        await SalesOrderRepository.updateItemReservedQty(
          line.id,
          new Prisma.Decimal(0),
          tx,
        );
      }
      const updated = await tx.salesOrder.update({
        where: { id },
        data: { status: "CANCELLED", cancelledAt: new Date() },
      });
      afterInventoryCommit(tx, () =>
        broadcastOrderStatus({ type: "SALES", ...updated }),
      );
      return updated;
    });
  }

  static async fulfill(
    id: number,
    input: {
      items: Array<{ productId: number; quantity: number }>;
      notes?: string;
      createdById: number;
    },
  ) {
    checkItems(input.items);
    return inventoryTransaction(async (tx) => {
      const order = await SalesOrderService.getById(id, tx);
      if (
        !["CONFIRMED", "RESERVED", "PARTIALLY_FULFILLED"].includes(order.status)
      ) {
        throw new UnprocessableEntityError(
          "This sales order cannot be fulfilled in its current status",
        );
      }

      const fulfillment = await SalesOrderRepository.createFulfillment(
        {
          fulfillmentNo: buildDocumentNumber("FUL"),
          salesOrder: { connect: { id } },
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

      for (const outgoing of input.items) {
        const line = order.items.find(
          (item) => item.productId === outgoing.productId,
        );
        if (!line) {
          throw new BadRequestError(
            `Product ${outgoing.productId} is not on this sales order`,
          );
        }

        const remaining = line.quantity.minus(line.fulfilledQty);
        if (toDecimal(outgoing.quantity).greaterThan(remaining)) {
          throw new UnprocessableEntityError(
            "Cannot fulfill more than the ordered quantity",
          );
        }

        const reservedRelease = Prisma.Decimal.min(
          line.reservedQty,
          toDecimal(outgoing.quantity),
        );

        await InventoryService.applyMovement(
          {
            type: "SALE_FULFILLMENT",
            productId: outgoing.productId,
            warehouseId: order.warehouseId,
            quantityDelta: -Math.abs(outgoing.quantity),
            reservedDelta: reservedRelease.negated(),
            referenceType: "SALES_FULFILLMENT",
            referenceId: fulfillment.id,
            createdById: input.createdById,
          },
          tx,
        );

        await SalesOrderRepository.updateItemFulfillment(
          line.id,
          line.fulfilledQty.plus(outgoing.quantity),
          line.reservedQty.minus(reservedRelease),
          tx,
        );
      }

      const refreshed = await SalesOrderRepository.findOrderItems(id, tx);
      const fullyFulfilled = refreshed.every((item) =>
        item.fulfilledQty.greaterThanOrEqualTo(item.quantity),
      );

      await SalesOrderRepository.updateStatus(
        id,
        fullyFulfilled ? "FULFILLED" : "PARTIALLY_FULFILLED",
        tx,
      );

      const updated = await SalesOrderRepository.findById(id, tx);
      await NotificationService.notifyUsersWithPermission(
        Permissions.SALES_ORDERS_READ,
        {
          eventType: "SALES_ORDER_UPDATE",
          title: "Goods dispatched",
          message: order.orderNumber,
          payload: { salesOrderId: id },
        },
        tx,
      );
      afterInventoryCommit(tx, () =>
        broadcastOrderStatus({ type: "SALES", ...updated! }),
      );
      return fulfillment;
    });
  }

  static async returnItems(
    id: number,
    input: {
      items: Array<{ productId: number; quantity: number }>;
      reason?: string;
      createdById: number;
    },
  ) {
    checkItems(input.items);
    return inventoryTransaction(async (tx) => {
      const order = await SalesOrderService.getById(id, tx);
      if (
        !["FULFILLED", "PARTIALLY_FULFILLED", "RETURNED"].includes(order.status)
      ) {
        throw new UnprocessableEntityError(
          "Only fulfilled sales orders can accept returns",
        );
      }

      validateReturn(input.items, order.items, order.returns);
      const created = await SalesOrderRepository.createReturn(
        {
          returnNumber: buildDocumentNumber("RET"),
          salesOrder: { connect: { id } },
          reason: input.reason,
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
        await InventoryService.applyMovement(
          {
            type: "SALE_RETURN",
            productId: incoming.productId,
            warehouseId: order.warehouseId,
            quantityDelta: Math.abs(incoming.quantity),
            referenceType: "SALES_RETURN",
            referenceId: created.id,
            createdById: input.createdById,
          },
          tx,
        );
      }

      const allReturns = [...order.returns, created];
      const allReturned = order.items.every((line) =>
        allReturns
          .flatMap((entry) => entry.items)
          .filter((item) => item.productId === line.productId)
          .reduce((sum, item) => sum.plus(item.quantity), new Prisma.Decimal(0))
          .greaterThanOrEqualTo(line.quantity),
      );
      const updated = await SalesOrderRepository.updateStatus(
        id,
        allReturned
          ? "RETURNED"
          : order.items.every((line) =>
                line.fulfilledQty.greaterThanOrEqualTo(line.quantity),
              )
            ? "FULFILLED"
            : "PARTIALLY_FULFILLED",
        tx,
      );
      afterInventoryCommit(tx, () =>
        broadcastOrderStatus({ type: "SALES", ...updated }),
      );
      return created;
    });
  }
}
