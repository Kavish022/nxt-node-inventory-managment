import {
  inventoryTransaction,
  lockRow,
} from "../../utils/inventoryTransaction";
import { ConflictError } from "../../utils/apiError";
import { Prisma, ProductStatus } from "@prisma/client";
import { prisma } from "../../config/db";
import { NotFoundError, BadRequestError } from "../../utils/apiError";
import { buildPagination } from "../../utils/pagination";
import { toDecimal } from "../../utils/stockMath";
import { CategoryRepository } from "../category/category.repository";
import { ProductRepository } from "./product.repository";

export class ProductService {
  static async list(query: {
    page: number;
    limit: number;
    search?: string;
    categoryId?: number;
    status?: ProductStatus;
  }) {
    const where: Prisma.ProductWhereInput = {
      deletedAt: null,
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search } },
              { sku: { contains: query.search } },
              { barcode: { contains: query.search } },
              { brand: { contains: query.search } },
            ],
          }
        : {}),
    };

    const { items, totalItems } = await ProductRepository.findManyPaginated(
      where,
      query.page,
      query.limit,
    );
    return buildPagination(items, query.page, query.limit, totalItems);
  }

  static async getById(id: number) {
    const product = await ProductRepository.findById(id);
    if (!product) {
      throw new NotFoundError("Product not found");
    }
    return product;
  }

  static async create(input: {
    sku: string;
    barcode?: string | null;
    name: string;
    description?: string | null;
    categoryId: number;
    brand?: string | null;
    unitOfMeasure?: string;
    costPrice: number;
    sellingPrice: number;
    minStockLevel?: number;
    maxStockLevel?: number | null;
    reorderQuantity?: number;
    status?: ProductStatus;
    images?: Array<{ url: string; altText?: string }>;
    createdById: number;
  }) {
    if (
      input.maxStockLevel != null &&
      input.maxStockLevel < (input.minStockLevel ?? 0)
    )
      throw new BadRequestError(
        "Maximum stock must be at least the minimum stock",
      );
    const category = await CategoryRepository.findById(input.categoryId);
    if (!category) {
      throw new NotFoundError("Category not found");
    }

    return ProductRepository.create({
      sku: input.sku.trim(),
      barcode: input.barcode?.trim() || null,
      name: input.name,
      description: input.description,
      brand: input.brand,
      unitOfMeasure: input.unitOfMeasure ?? "pcs",
      costPrice: toDecimal(input.costPrice),
      sellingPrice: toDecimal(input.sellingPrice),
      minStockLevel: toDecimal(input.minStockLevel ?? 0),
      maxStockLevel:
        input.maxStockLevel != null ? toDecimal(input.maxStockLevel) : null,
      reorderQuantity: toDecimal(input.reorderQuantity ?? 0),
      status: input.status ?? "ACTIVE",
      category: { connect: { id: input.categoryId } },
      createdBy: { connect: { id: input.createdById } },
      images: input.images
        ? {
            create: input.images.map((image, index) => ({
              url: image.url,
              altText: image.altText,
              sortOrder: index,
            })),
          }
        : undefined,
    });
  }

  static async update(
    id: number,
    input: Partial<{
      sku: string;
      barcode: string | null;
      name: string;
      description: string | null;
      categoryId: number;
      brand: string | null;
      unitOfMeasure: string;
      costPrice: number;
      sellingPrice: number;
      minStockLevel: number;
      maxStockLevel: number | null;
      reorderQuantity: number;
      status: ProductStatus;
      images: Array<{ url: string; altText?: string }>;
    }>,
  ) {
    const current = await ProductService.getById(id);
    const maximum =
      input.maxStockLevel === undefined
        ? current.maxStockLevel
        : input.maxStockLevel;
    const minimum = input.minStockLevel ?? current.minStockLevel;
    if (maximum != null && toDecimal(maximum).lessThan(minimum))
      throw new BadRequestError(
        "Maximum stock must be at least the minimum stock",
      );

    return prisma.$transaction(async (tx) => {
      if (input.images) {
        await ProductRepository.deleteImages(id, tx);
      }

      return ProductRepository.update(
        id,
        {
          sku: input.sku?.trim(),
          barcode:
            input.barcode === undefined
              ? undefined
              : input.barcode?.trim() || null,
          name: input.name,
          description: input.description,
          category: input.categoryId
            ? { connect: { id: input.categoryId } }
            : undefined,
          brand: input.brand,
          unitOfMeasure: input.unitOfMeasure,
          costPrice:
            input.costPrice !== undefined
              ? toDecimal(input.costPrice)
              : undefined,
          sellingPrice:
            input.sellingPrice !== undefined
              ? toDecimal(input.sellingPrice)
              : undefined,
          minStockLevel:
            input.minStockLevel !== undefined
              ? toDecimal(input.minStockLevel)
              : undefined,
          maxStockLevel:
            input.maxStockLevel === undefined
              ? undefined
              : input.maxStockLevel === null
                ? null
                : toDecimal(input.maxStockLevel),
          reorderQuantity:
            input.reorderQuantity !== undefined
              ? toDecimal(input.reorderQuantity)
              : undefined,
          status: input.status,
          images: input.images
            ? {
                create: input.images.map((image, index) => ({
                  url: image.url,
                  altText: image.altText,
                  sortOrder: index,
                })),
              }
            : undefined,
        },
        tx,
      );
    });
  }

  static async archive(id: number) {
    return inventoryTransaction(async (tx) => {
      await lockRow(tx, "products", id);
      const stock = await tx.warehouseStock.count({
        where: {
          productId: id,
          OR: [{ quantity: { not: 0 } }, { reservedQuantity: { not: 0 } }],
        },
      });
      const purchases = await tx.purchaseOrderItem.count({
        where: {
          productId: id,
          purchaseOrder: {
            status: {
              in: [
                "DRAFT",
                "PENDING_APPROVAL",
                "APPROVED",
                "PARTIALLY_RECEIVED",
              ],
            },
          },
        },
      });
      const sales = await tx.salesOrderItem.count({
        where: {
          productId: id,
          salesOrder: {
            status: {
              in: ["DRAFT", "CONFIRMED", "RESERVED", "PARTIALLY_FULFILLED"],
            },
          },
        },
      });
      if (stock || purchases || sales)
        throw new ConflictError(
          "Resolve stock and open orders before archiving this product",
        );
      return ProductRepository.archive(id, tx);
    });
  }
}
