import {
  inventoryTransaction,
  lockRow,
} from "../../utils/inventoryTransaction";
import { ConflictError } from "../../utils/apiError";
import { Prisma, WarehouseStatus } from "@prisma/client";
import { NotFoundError } from "../../utils/apiError";
import { buildPagination } from "../../utils/pagination";
import { WarehouseRepository } from "./warehouse.repository";

export class WarehouseService {
  static async list(query: { page: number; limit: number; search?: string }) {
    const where: Prisma.WarehouseWhereInput = {
      deletedAt: null,
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search } },
              { code: { contains: query.search } },
            ],
          }
        : {}),
    };

    const { items, totalItems } = await WarehouseRepository.findManyPaginated(
      where,
      query.page,
      query.limit,
    );
    return buildPagination(items, query.page, query.limit, totalItems);
  }

  static async getById(id: number) {
    const warehouse = await WarehouseRepository.findById(id);
    if (!warehouse) {
      throw new NotFoundError("Warehouse not found");
    }
    return warehouse;
  }

  static async create(input: {
    code: string;
    name: string;
    address?: string | null;
    city?: string | null;
    country?: string | null;
    managerId?: number;
    status?: WarehouseStatus;
  }) {
    return WarehouseRepository.create({
      code: input.code,
      name: input.name,
      address: input.address,
      city: input.city,
      country: input.country,
      status: input.status,
      manager: input.managerId
        ? { connect: { id: input.managerId } }
        : undefined,
    });
  }

  static async update(
    id: number,
    input: Partial<{
      code: string;
      name: string;
      address: string | null;
      city: string | null;
      country: string | null;
      managerId: number | null;
      status: WarehouseStatus;
    }>,
  ) {
    await WarehouseService.getById(id);
    return WarehouseRepository.update(id, {
      code: input.code,
      name: input.name,
      address: input.address,
      city: input.city,
      country: input.country,
      status: input.status,
      manager:
        input.managerId === null
          ? { disconnect: true }
          : input.managerId !== undefined
            ? { connect: { id: input.managerId } }
            : undefined,
    });
  }

  static async archive(id: number) {
    return inventoryTransaction(async (tx) => {
      await lockRow(tx, "warehouses", id);
      const stock = await tx.warehouseStock.count({
        where: {
          warehouseId: id,
          OR: [{ quantity: { not: 0 } }, { reservedQuantity: { not: 0 } }],
        },
      });
      const purchases = await tx.purchaseOrder.count({
        where: {
          warehouseId: id,
          status: {
            in: ["DRAFT", "PENDING_APPROVAL", "APPROVED", "PARTIALLY_RECEIVED"],
          },
        },
      });
      const sales = await tx.salesOrder.count({
        where: {
          warehouseId: id,
          status: {
            in: ["DRAFT", "CONFIRMED", "RESERVED", "PARTIALLY_FULFILLED"],
          },
        },
      });
      if (stock || purchases || sales)
        throw new ConflictError(
          "Resolve stock and open orders before archiving this warehouse",
        );
      return WarehouseRepository.archive(id, tx);
    });
  }
}
