import {
  inventoryTransaction,
  lockRow,
} from "../../utils/inventoryTransaction";
import { ConflictError } from "../../utils/apiError";
import { PartnerStatus, Prisma } from "@prisma/client";
import { NotFoundError } from "../../utils/apiError";
import { buildPagination } from "../../utils/pagination";
import { CustomerRepository } from "./customer.repository";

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

    const { items, totalItems } = await CustomerRepository.findManyPaginated(
      where,
      query.page,
      query.limit,
    );
    return buildPagination(items, query.page, query.limit, totalItems);
  }

  static async getById(id: number) {
    const customer = await CustomerRepository.findById(id);
    if (!customer) {
      throw new NotFoundError("Customer not found");
    }
    return customer;
  }

  static async create(input: {
    name: string;
    email?: string | null;
    phone?: string | null;
    billingAddress?: string | null;
    shippingAddress?: string | null;
    city?: string | null;
    country?: string | null;
  }) {
    return CustomerRepository.create(input);
  }

  static async update(
    id: number,
    input: Partial<{
      name: string;
      email: string | null;
      phone: string | null;
      billingAddress: string | null;
      shippingAddress: string | null;
      city: string | null;
      country: string | null;
      status: PartnerStatus;
    }>,
  ) {
    await CustomerService.getById(id);
    return CustomerRepository.update(id, input);
  }

  static async archive(id: number) {
    return inventoryTransaction(async (tx) => {
      await lockRow(tx, "customers", id);
      const open = await tx.salesOrder.count({
        where: {
          customerId: id,
          status: {
            in: ["DRAFT", "CONFIRMED", "RESERVED", "PARTIALLY_FULFILLED"],
          },
        },
      });
      if (open)
        throw new ConflictError(
          "Resolve open sales orders before archiving this customer",
        );
      return CustomerRepository.archive(id, tx);
    });
  }
}
