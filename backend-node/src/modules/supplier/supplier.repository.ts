import { PartnerStatus, Prisma } from '@prisma/client';
import { prisma } from '../../config/db';

type Tx = Prisma.TransactionClient;

export class SupplierRepository {
  static async findManyPaginated(
    where: Prisma.SupplierWhereInput,
    page: number,
    limit: number,
    tx: Tx | typeof prisma = prisma
  ) {
    const [items, totalItems] = await Promise.all([
      tx.supplier.findMany({
        where,
        include: { _count: { select: { purchaseOrders: true, products: true } } },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { name: 'asc' },
      }),
      tx.supplier.count({ where }),
    ]);

    return { items, totalItems };
  }

  static async findById(id: number, tx: Tx | typeof prisma = prisma) {
    return tx.supplier.findFirst({
      where: { id, deletedAt: null },
      include: {
        products: { include: { product: true } },
        purchaseOrders: { orderBy: { createdAt: 'desc' }, take: 20 },
      },
    });
  }

  static async create(data: Prisma.SupplierCreateInput, tx: Tx | typeof prisma = prisma) {
    return tx.supplier.create({ data });
  }

  static async update(id: number, data: Prisma.SupplierUpdateInput, tx: Tx | typeof prisma = prisma) {
    return tx.supplier.update({
      where: { id },
      data,
    });
  }

  static async replaceProducts(supplierId: number, productIds: number[], tx: Tx | typeof prisma = prisma) {
    await tx.supplierProduct.deleteMany({ where: { supplierId } });
    if (productIds.length > 0) {
      await tx.supplierProduct.createMany({
        data: productIds.map((productId) => ({ supplierId, productId })),
      });
    }
  }

  static async archive(id: number, tx: Tx | typeof prisma = prisma) {
    return tx.supplier.update({
      where: { id },
      data: { status: PartnerStatus.ARCHIVED, deletedAt: new Date() },
    });
  }
}
