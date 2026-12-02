import { PartnerStatus, Prisma } from '@prisma/client';
import { prisma } from '../../config/db';

type Tx = Prisma.TransactionClient;

export class CustomerRepository {
  static async findManyPaginated(
    where: Prisma.CustomerWhereInput,
    page: number,
    limit: number,
    tx: Tx | typeof prisma = prisma
  ) {
    const [items, totalItems] = await Promise.all([
      tx.customer.findMany({
        where,
        include: { _count: { select: { salesOrders: true } } },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { name: 'asc' },
      }),
      tx.customer.count({ where }),
    ]);

    return { items, totalItems };
  }

  static async findById(id: number, tx: Tx | typeof prisma = prisma) {
    return tx.customer.findFirst({
      where: { id, deletedAt: null },
      include: { salesOrders: { orderBy: { createdAt: 'desc' }, take: 20 } },
    });
  }

  static async create(data: Prisma.CustomerCreateInput, tx: Tx | typeof prisma = prisma) {
    return tx.customer.create({ data });
  }

  static async update(id: number, data: Prisma.CustomerUpdateInput, tx: Tx | typeof prisma = prisma) {
    return tx.customer.update({
      where: { id },
      data,
    });
  }

  static async archive(id: number, tx: Tx | typeof prisma = prisma) {
    return tx.customer.update({
      where: { id },
      data: { status: PartnerStatus.ARCHIVED, deletedAt: new Date() },
    });
  }
}
