import { inventoryTransaction } from "../../utils/inventoryTransaction";
import { Prisma } from "@prisma/client";
import { ConflictError, NotFoundError } from "../../utils/apiError";
import { slugify } from "../../utils/identifiers";
import { buildPagination } from "../../utils/pagination";
import { CategoryRepository } from "./category.repository";

export class CategoryService {
  static async list(query: { page: number; limit: number; search?: string }) {
    const where: Prisma.CategoryWhereInput = {
      deletedAt: null,
      ...(query.search ? { name: { contains: query.search } } : {}),
    };

    const { items, totalItems } = await CategoryRepository.findManyPaginated(
      where,
      query.page,
      query.limit,
    );
    return buildPagination(items, query.page, query.limit, totalItems);
  }

  static async tree() {
    return CategoryRepository.findTree();
  }

  static async create(input: {
    name: string;
    description?: string | null;
    parentId?: number;
  }) {
    if (input.parentId) {
      const parent = await CategoryRepository.findById(input.parentId);
      if (!parent) {
        throw new NotFoundError("Parent category not found");
      }
    }

    const slug = slugify(input.name);
    const existing = await CategoryRepository.findBySlug(slug);
    if (existing && !existing.deletedAt) {
      throw new ConflictError("A category with this name already exists");
    }

    return CategoryRepository.create({
      name: input.name,
      slug,
      description: input.description,
      parent: input.parentId ? { connect: { id: input.parentId } } : undefined,
    });
  }

  static async update(
    id: number,
    input: {
      name?: string;
      description?: string | null;
      parentId?: number | null;
    },
  ) {
    return inventoryTransaction(async (tx) => {
      // Hierarchy changes are rare. Lock the category set in stable order so
      // simultaneous reparenting cannot create a cycle.
      await tx.$queryRaw`SELECT id FROM categories ORDER BY id FOR UPDATE`;
      const category = await CategoryRepository.findById(id, tx);
      if (!category) throw new NotFoundError("Category not found");
      const seen = new Set([id]);
      let parentId = input.parentId;
      while (parentId) {
        if (seen.has(parentId))
          throw new ConflictError("Category hierarchy cannot contain a cycle");
        seen.add(parentId);
        const parent = await CategoryRepository.findById(parentId, tx);
        if (!parent) throw new NotFoundError("Parent category not found");
        parentId = parent.parentId;
      }
      return CategoryRepository.update(
        id,
        {
          name: input.name,
          description: input.description,
          parent:
            input.parentId === null
              ? { disconnect: true }
              : input.parentId !== undefined
                ? { connect: { id: input.parentId } }
                : undefined,
          ...(input.name ? { slug: slugify(input.name) } : {}),
        },
        tx,
      );
    });
  }

  static async remove(id: number) {
    const category = await CategoryRepository.findByIdWithCount(id);
    if (!category) {
      throw new NotFoundError("Category not found");
    }
    if (category._count.products > 0 || category._count.children > 0) {
      throw new ConflictError(
        "Cannot delete a category that still has products or subcategories",
      );
    }

    return CategoryRepository.softDelete(id);
  }
}
