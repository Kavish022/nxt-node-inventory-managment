import {
  inventoryTransaction,
  lockRow,
} from "../../utils/inventoryTransaction";
import { ConflictError } from "../../utils/apiError";
import { PartnerStatus, Prisma } from "@prisma/client";
import { prisma } from "../../config/db";
import { NotFoundError } from "../../utils/apiError";
import { buildPagination } from "../../utils/pagination";
import { SupplierRepository } from "./supplier.repository";

export class SupplierService {
  static async list(query: { page: number; limit: number; search?: string }) {
    const where: Prisma.SupplierWhereInput = {
      deletedAt: null,
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search } },
              { email: { contains: query.search } },
              { phone: { contains: query.search } },
            ],
          }
        : {}),
    };

    const { items, totalItems } = await SupplierRepository.findManyPaginated(
      where,
      query.page,
      query.limit,
    );
    return buildPagination(items, query.page, query.limit, totalItems);
  }

  static async getById(id: number) {
    const supplier = await SupplierRepository.findById(id);
    if (!supplier) {
      throw new NotFoundError("Supplier not found");
    }
    return supplier;
  }

  static async create(input: {
    name: string;
    email?: string | null;
    phone?: string | null;
    address?: string | null;
    city?: string | null;
    country?: string | null;
    taxId?: string | null;
    productIds?: number[];
  }) {
    return SupplierRepository.create({
      name: input.name,
      email: input.email,
      phone: input.phone,
      address: input.address,
      city: input.city,
      country: input.country,
      taxId: input.taxId,
      products: input.productIds
        ? { create: input.productIds.map((productId) => ({ productId })) }
        : undefined,
    });
  }

  static async update(
    id: number,
    input: Partial<{
      name: string;
      email: string | null;
      phone: string | null;
      address: string | null;
      city: string | null;
      country: string | null;
      taxId: string | null;
      status: PartnerStatus;
      productIds: number[];
    }>,
  ) {
    await SupplierService.getById(id);

    return prisma.$transaction(async (tx) => {
      if (input.productIds) {
        await SupplierRepository.replaceProducts(id, input.productIds, tx);
      }

      const { productIds: _productIds, ...data } = input;
      return SupplierRepository.update(id, data, tx);
    });
  }

  static async archive(id: number) {
    return inventoryTransaction(async (tx) => {
      await lockRow(tx, "suppliers", id);
      const open = await tx.purchaseOrder.count({
        where: {
          supplierId: id,
          status: {
            in: ["DRAFT", "PENDING_APPROVAL", "APPROVED", "PARTIALLY_RECEIVED"],
          },
        },
      });
      if (open)
        throw new ConflictError(
          "Resolve open purchase orders before archiving this supplier",
        );
      return SupplierRepository.archive(id, tx);
    });
  }
}
