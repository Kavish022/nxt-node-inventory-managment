import { Prisma } from '@prisma/client';
import { prisma } from '../../config/db';

type Tx = Prisma.TransactionClient;

export class CategoryRepository {
  static async findManyPaginated(
    where: Prisma.CategoryWhereInput,
    page: number,
    limit: number,
    tx: Tx | typeof prisma = prisma
  ) {
    const [items, totalItems] = await Promise.all([
      tx.category.findMany({
        where,
        include: { parent: true, _count: { select: { products: true, children: true } } },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { name: 'asc' },
      }),
      tx.category.count({ where }),
    ]);

    return { items, totalItems };
  }

  static async findTree(tx: Tx | typeof prisma = prisma) {
    return tx.category.findMany({
      where: { deletedAt: null, parentId: null },
      include: {
        children: {
          where: { deletedAt: null },
          include: { children: { where: { deletedAt: null } } },
        },
      },
      orderBy: { name: 'asc' },
    });
  }

  static async findById(id: number, tx: Tx | typeof prisma = prisma) {
    return tx.category.findFirst({
      where: { id, deletedAt: null },
    });
  }

  static async findByIdWithCount(id: number, tx: Tx | typeof prisma = prisma) {
    return tx.category.findFirst({
      where: { id, deletedAt: null },
      include: { _count: { select: { products: true, children: true } } },
    });
  }

  static async findBySlug(slug: string, tx: Tx | typeof prisma = prisma) {
    return tx.category.findUnique({
      where: { slug },
    });
  }

  static async create(data: Prisma.CategoryCreateInput, tx: Tx | typeof prisma = prisma) {
    return tx.category.create({ data });
  }

  static async update(id: number, data: Prisma.CategoryUpdateInput, tx: Tx | typeof prisma = prisma) {
    return tx.category.update({
      where: { id },
      data,
    });
  }

  static async softDelete(id: number, tx: Tx | typeof prisma = prisma) {
    return tx.category.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }
}
