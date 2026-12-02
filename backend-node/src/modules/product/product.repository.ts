import { Prisma, ProductStatus } from '@prisma/client';
import { prisma } from '../../config/db';

type Tx = Prisma.TransactionClient;

export class ProductRepository {
  static async findManyPaginated(
    where: Prisma.ProductWhereInput,
    page: number,
    limit: number,
    tx: Tx | typeof prisma = prisma
  ) {
    const [items, totalItems] = await Promise.all([
      tx.product.findMany({
        where,
        include: {
          category: true,
          images: { orderBy: { sortOrder: 'asc' } },
          stocks: { include: { warehouse: true } },
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      tx.product.count({ where }),
    ]);

    return { items, totalItems };
  }

  static async findById(id: number, tx: Tx | typeof prisma = prisma) {
    return tx.product.findFirst({
      where: { id, deletedAt: null },
      include: {
        category: true,
        images: { orderBy: { sortOrder: 'asc' } },
        stocks: { include: { warehouse: true } },
        supplierProducts: { include: { supplier: true } },
      },
    });
  }

  static async findBySku(sku: string, tx: Tx | typeof prisma = prisma) {
    return tx.product.findUnique({
      where: { sku },
    });
  }

  static async create(data: Prisma.ProductCreateInput, tx: Tx | typeof prisma = prisma) {
    return tx.product.create({
      data,
      include: { category: true, images: true },
    });
  }

  static async update(id: number, data: Prisma.ProductUpdateInput, tx: Tx | typeof prisma = prisma) {
    return tx.product.update({
      where: { id },
      data,
      include: { category: true, images: true },
    });
  }

  static async deleteImages(productId: number, tx: Tx | typeof prisma = prisma) {
    return tx.productImage.deleteMany({ where: { productId } });
  }

  static async archive(id: number, tx: Tx | typeof prisma = prisma) {
    return tx.product.update({
      where: { id },
      data: { status: ProductStatus.ARCHIVED, deletedAt: new Date() },
    });
  }
}
