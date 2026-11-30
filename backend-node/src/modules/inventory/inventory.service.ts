import { Prisma, StockMovementType } from "@prisma/client";
import { prisma } from "../../config/db";
import { Permissions } from "../../constants/permissions";
import { NotFoundError, UnprocessableEntityError } from "../../utils/apiError";
import { buildPagination } from "../../utils/pagination";
import { applyStockDelta, toDecimal } from "../../utils/stockMath";
import { NotificationService } from "../notification/notification.service";
import { broadcastStockUpdate } from "../../socket";
import { InventoryRepository } from "./inventory.repository";
import { ProductRepository } from "../product/product.repository";
import { WarehouseRepository } from "../warehouse/warehouse.repository";
import {
  inventoryTransaction,
  afterInventoryCommit,
  lockRow,
} from "../../utils/inventoryTransaction";

type Tx = Prisma.TransactionClient;

interface MovementInput {
  type: StockMovementType;
  productId: number;
  warehouseId: number;
  quantityDelta: Prisma.Decimal | number | string;
  unitCost?: Prisma.Decimal | number | string;
  referenceType?: string;
  referenceId?: number;
  notes?: string;
  createdById?: number;
  reservedDelta?: Prisma.Decimal | number | string;
}

export class InventoryService {
  static async getSettings() {
    const existing = await InventoryRepository.getSettings();
    if (existing) {
      return existing;
    }
    return InventoryRepository.createDefaultSettings();
  }

  static async updateSettings(allowNegativeStock: boolean) {
    const current = await InventoryService.getSettings();
    return InventoryRepository.updateSettings(current.id, allowNegativeStock);
  }

  static async applyMovement(input: MovementInput, client: Tx) {
    await InventoryRepository.lockStock(
      input.warehouseId,
      input.productId,
      client,
    );
    const settings = await InventoryRepository.getSettings(client);
    const allowNegativeStock = settings?.allowNegativeStock ?? false;
    const delta = toDecimal(input.quantityDelta);
    const reservedDelta = toDecimal(input.reservedDelta ?? 0);

    const stock = await InventoryRepository.getStock(
      input.warehouseId,
      input.productId,
      client,
    );

    const currentQty = stock?.quantity ?? new Prisma.Decimal(0);
    const currentReserved = stock?.reservedQuantity ?? new Prisma.Decimal(0);

    let nextQty: Prisma.Decimal;
    try {
      nextQty = applyStockDelta(currentQty, delta, allowNegativeStock);
    } catch {
      throw new UnprocessableEntityError(
        "Insufficient stock for this operation",
      );
    }

    const nextReserved = currentReserved.plus(reservedDelta);
    if (nextQty.greaterThan("9999999999.9999"))
      throw new UnprocessableEntityError(
        "The resulting stock balance exceeds the supported quantity limit",
      );
    if (nextReserved.lessThan(0) || nextReserved.greaterThan(nextQty)) {
      throw new UnprocessableEntityError(
        "Reserved quantity is invalid for the available stock",
      );
    }

    const upserted = await InventoryRepository.upsertStock(
      input.warehouseId,
      input.productId,
      nextQty,
      nextReserved,
      client,
    );

    const movement = await InventoryRepository.createMovement(
      {
        type: input.type,
        productId: input.productId,
        warehouseId: input.warehouseId,
        quantity: delta,
        resultingQuantity: nextQty,
        unitCost: input.unitCost ? toDecimal(input.unitCost) : undefined,
        referenceType: input.referenceType,
        referenceId: input.referenceId,
        notes: input.notes,
        createdById: input.createdById,
      },
      client,
    );
    if (
      delta.lessThan(0) &&
      !["TRANSFER_OUT", "TRANSFER_IN"].includes(input.type)
    ) {
      await InventoryService.raiseStockAlerts(input.productId, client, delta);
    }

    afterInventoryCommit(client, () =>
      broadcastStockUpdate({
        productId: input.productId,
        warehouseId: input.warehouseId,
        quantity: upserted.quantity.toString(),
        type: input.type,
      }),
    );

    return { stock: upserted, movement };
  }

  static async adjust(input: {
    productId: number;
    warehouseId: number;
    quantity: number;
    type: Extract<
      StockMovementType,
      "STOCK_IN" | "STOCK_OUT" | "ADJUSTMENT" | "OPENING" | "RECONCILIATION"
    >;
    notes?: string;
    createdById: number;
  }) {
    const signedQuantity =
      input.type === "STOCK_OUT"
        ? -Math.abs(input.quantity)
        : Math.abs(input.quantity);

    return inventoryTransaction(async (tx) => {
      await lockRow(tx, "products", input.productId);
      await lockRow(tx, "warehouses", input.warehouseId);
      const product = await ProductRepository.findById(input.productId, tx);
      const warehouse = await WarehouseRepository.findById(
        input.warehouseId,
        tx,
      );
      if (!product || !warehouse)
        throw new NotFoundError("Product or warehouse not found");
      if (product.status !== "ACTIVE" || warehouse.status !== "ACTIVE")
        throw new UnprocessableEntityError(
          "Choose an active product and warehouse",
        );
      if (input.type === "ADJUSTMENT" || input.type === "RECONCILIATION") {
        await InventoryRepository.lockStock(
          input.warehouseId,
          input.productId,
          tx,
        );
        const current = await InventoryRepository.getStock(
          input.warehouseId,
          input.productId,
          tx,
        );
        const currentQty = current?.quantity ?? new Prisma.Decimal(0);
        const delta = toDecimal(input.quantity).minus(currentQty);
        return InventoryService.applyMovement(
          {
            type: input.type,
            productId: input.productId,
            warehouseId: input.warehouseId,
            quantityDelta: delta,
            notes: input.notes,
            createdById: input.createdById,
          },
          tx,
        );
      }

      return InventoryService.applyMovement(
        {
          type: input.type,
          productId: input.productId,
          warehouseId: input.warehouseId,
          quantityDelta: signedQuantity,
          notes: input.notes,
          createdById: input.createdById,
        },
        tx,
      );
    });
  }

  static async transfer(input: {
    productId: number;
    fromWarehouseId: number;
    toWarehouseId: number;
    quantity: number;
    notes?: string;
    createdById: number;
  }) {
    if (input.fromWarehouseId === input.toWarehouseId) {
      throw new UnprocessableEntityError(
        "Source and destination warehouses must be different",
      );
    }

    return inventoryTransaction(async (tx) => {
      await lockRow(tx, "products", input.productId);
      for (const id of [input.fromWarehouseId, input.toWarehouseId].sort(
        (a, b) => a - b,
      ))
        await lockRow(tx, "warehouses", id);
      const [product, source, destination] = await Promise.all([
        ProductRepository.findById(input.productId, tx),
        WarehouseRepository.findById(input.fromWarehouseId, tx),
        WarehouseRepository.findById(input.toWarehouseId, tx),
      ]);
      if (
        !product ||
        product.status !== "ACTIVE" ||
        !source ||
        !destination ||
        source.status !== "ACTIVE" ||
        destination.status !== "ACTIVE"
      ) {
        throw new UnprocessableEntityError(
          "Transfers require an active product and active warehouses",
        );
      }
      const outgoing = await InventoryService.applyMovement(
        {
          type: "TRANSFER_OUT",
          productId: input.productId,
          warehouseId: input.fromWarehouseId,
          quantityDelta: -Math.abs(input.quantity),
          notes: input.notes,
          createdById: input.createdById,
          referenceType: "WAREHOUSE_TRANSFER",
        },
        tx,
      );

      const incoming = await InventoryService.applyMovement(
        {
          type: "TRANSFER_IN",
          productId: input.productId,
          warehouseId: input.toWarehouseId,
          quantityDelta: Math.abs(input.quantity),
          notes: input.notes,
          createdById: input.createdById,
          referenceType: "WAREHOUSE_TRANSFER",
          referenceId: outgoing.movement.id,
        },
        tx,
      );

      await InventoryRepository.updateMovement(
        outgoing.movement.id,
        { referenceId: incoming.movement.id },
        tx,
      );

      await NotificationService.notifyUsersWithPermission(
        Permissions.INVENTORY_READ,
        {
          eventType: "WAREHOUSE_TRANSFER",
          title: "Warehouse transfer completed",
          message: `Transferred ${input.quantity} units of product #${input.productId}`,
          payload: input,
        },
        tx,
      );
      return { outgoing, incoming };
    });
  }

  static async listStock(query: {
    page: number;
    limit: number;
    search?: string;
    warehouseId?: number;
    categoryId?: number;
    lowStock?: boolean;
  }) {
    const where: Prisma.WarehouseStockWhereInput = {
      product: {
        deletedAt: null,
        ...(query.search
          ? {
              OR: [
                { name: { contains: query.search } },
                { sku: { contains: query.search } },
                { barcode: { contains: query.search } },
              ],
            }
          : {}),
        ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      },
      warehouse: { deletedAt: null },
      ...(query.warehouseId ? { warehouseId: query.warehouseId } : {}),
    };

    if (query.lowStock) {
      // Filter before pagination. Thresholds live on Product, so select qualifying
      // IDs in SQL rather than comparing only the current page in JavaScript.
      const ids = await prisma.$queryRaw<Array<{ id: number }>>`
        SELECT s.id FROM warehouse_stocks s JOIN products p ON p.id = s.productId
        WHERE s.quantity <= p.minStockLevel`;
      where.id = { in: ids.map((row) => row.id) };
    }
    const { items, totalItems } = await InventoryRepository.findStocksPaginated(
      where,
      query.page,
      query.limit,
    );
    return buildPagination(items, query.page, query.limit, totalItems);
  }

  static async listMovements(query: {
    page: number;
    limit: number;
    productId?: number;
    warehouseId?: number;
    type?: StockMovementType;
  }) {
    const where: Prisma.StockMovementWhereInput = {
      ...(query.productId ? { productId: query.productId } : {}),
      ...(query.warehouseId ? { warehouseId: query.warehouseId } : {}),
      ...(query.type ? { type: query.type } : {}),
    };

    const { items, totalItems } =
      await InventoryRepository.findMovementsPaginated(
        where,
        query.page,
        query.limit,
      );
    return buildPagination(items, query.page, query.limit, totalItems);
  }

  static async raiseStockAlerts(
    productId: number,
    client: Tx,
    delta: Prisma.Decimal,
  ) {
    const product = await InventoryRepository.findProductWithStocks(
      productId,
      client,
    );
    if (!product) {
      return;
    }

    const total = product.stocks.reduce(
      (sum, stock) => sum.plus(stock.quantity),
      new Prisma.Decimal(0),
    );
    const previous = total.minus(delta);

    if (total.lessThanOrEqualTo(0) && previous.greaterThan(0)) {
      await NotificationService.notifyUsersWithPermission(
        Permissions.INVENTORY_READ,
        {
          eventType: "OUT_OF_STOCK",
          title: "Product is out of stock",
          message: `${product.name} (${product.sku}) has reached zero quantity.`,
          payload: { productId },
        },
        client,
      );
      return;
    }

    if (
      total.lessThanOrEqualTo(product.minStockLevel) &&
      previous.greaterThan(product.minStockLevel)
    ) {
      await NotificationService.notifyUsersWithPermission(
        Permissions.INVENTORY_READ,
        {
          eventType: "LOW_STOCK",
          title: "Low stock alert",
          message: `${product.name} (${product.sku}) is at or below the minimum stock level.`,
          payload: { productId, quantity: total.toString() },
        },
        client,
      );
    }
  }
}
