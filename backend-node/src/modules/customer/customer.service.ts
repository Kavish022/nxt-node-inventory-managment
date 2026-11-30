import { PartnerStatus, Prisma } from '@prisma/client';
import { NotFoundError } from '../../utils/apiError';
import { buildPagination } from '../../utils/pagination';
import { CustomerRepository } from './customer.repository';

export class CustomerService {
  static async list(query: { page: number; limit: number; search?: string }) {
    const where: Prisma.CustomerWhereInput = {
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

    const { items, totalItems } = await CustomerRepository.findManyPaginated(where, query.page, query.limit);
    return buildPagination(items, query.page, query.limit, totalItems);
  }

  static async getById(id: number) {
    const customer = await CustomerRepository.findById(id);
    if (!customer) {
      throw new NotFoundError('Customer not found');
    }
    return customer;
  }

  static async create(input: {
    name: string;
    email?: string;
    phone?: string;
    billingAddress?: string;
    shippingAddress?: string;
    city?: string;
    country?: string;
  }) {
    return CustomerRepository.create(input);
  }

  static async update(
    id: number,
    input: Partial<{
      name: string;
      email: string;
      phone: string;
      billingAddress: string;
      shippingAddress: string;
      city: string;
      country: string;
      status: PartnerStatus;
    }>
  ) {
    await CustomerService.getById(id);
    return CustomerRepository.update(id, input);
  }

  static async archive(id: number) {
    await CustomerService.getById(id);
    return CustomerRepository.archive(id);
  }
}
