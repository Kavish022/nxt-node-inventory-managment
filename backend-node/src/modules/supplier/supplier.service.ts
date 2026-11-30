import { PartnerStatus, Prisma } from '@prisma/client';
import { prisma } from '../../config/db';
import { NotFoundError } from '../../utils/apiError';
import { buildPagination } from '../../utils/pagination';
import { SupplierRepository } from './supplier.repository';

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

    const { items, totalItems } = await SupplierRepository.findManyPaginated(where, query.page, query.limit);
    return buildPagination(items, query.page, query.limit, totalItems);
  }

  static async getById(id: number) {
    const supplier = await SupplierRepository.findById(id);
    if (!supplier) {
      throw new NotFoundError('Supplier not found');
    }
    return supplier;
  }

  static async create(input: {
    name: string;
    email?: string;
    phone?: string;
    address?: string;
    city?: string;
    country?: string;
    taxId?: string;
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
      email: string;
      phone: string;
      address: string;
      city: string;
      country: string;
      taxId: string;
      status: PartnerStatus;
      productIds: number[];
    }>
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
    await SupplierService.getById(id);
    return SupplierRepository.archive(id);
  }
}
