import { Prisma, WarehouseStatus } from '@prisma/client';
import { prisma } from '../../config/db';

type Tx = Prisma.TransactionClient;

export class WarehouseRepository {
  static async findManyPaginated(
    where: Prisma.WarehouseWhereInput,
    page: number,
    limit: number,
    tx: Tx | typeof prisma = prisma
  ) {
    const [items, totalItems] = await Promise.all([
      tx.warehouse.findMany({
        where,
        include: {
          manager: { select: { id: true, name: true, email: true } },
          _count: { select: { stocks: true } },
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { name: 'asc' },
      }),
      tx.warehouse.count({ where }),
    ]);

    return { items, totalItems };
  }

  static async findById(id: number, tx: Tx | typeof prisma = prisma) {
    return tx.warehouse.findFirst({
      where: { id, deletedAt: null },
      include: {
        manager: { select: { id: true, name: true, email: true } },
        stocks: { include: { product: true } },
      },
    });
  }

  static async create(data: Prisma.WarehouseCreateInput, tx: Tx | typeof prisma = prisma) {
    return tx.warehouse.create({ data });
  }

  static async update(id: number, data: Prisma.WarehouseUpdateInput, tx: Tx | typeof prisma = prisma) {
    return tx.warehouse.update({
      where: { id },
      data,
    });
  }

  static async archive(id: number, tx: Tx | typeof prisma = prisma) {
    return tx.warehouse.update({
      where: { id },
      data: { status: WarehouseStatus.INACTIVE, deletedAt: new Date() },
    });
  }
}
