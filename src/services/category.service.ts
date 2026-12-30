import { db } from "../prisma/db.js";
import { categoryRepository } from "../repositories/category.repository.js";
import type {
  CategoryCreateData,
  CategoryUpdateData,
} from "../types/category.types.js";
import {
  paginationMetadata,
  paginationOffset,
} from "../utils/paginate.js";

export class CategoryTypeInUseError extends Error {
  constructor() {
    super("Category type cannot be changed while active transactions use this category");
    this.name = "CategoryTypeInUseError";
  }
}

export function createCategory(userId: string, input: CategoryCreateData) {
  return categoryRepository.create(userId, input);
}

export async function listCategories(userId: string, page: number, limit: number) {
  const { categories, totalItems } = await categoryRepository.listByUser(
    userId,
    paginationOffset(page, limit),
    limit,
  );

  return {
    categories,
    pagination: paginationMetadata(page, limit, totalItems),
  };
}

export function getCategory(userId: string, categoryId: string) {
  return categoryRepository.findById(userId, categoryId);
}

export async function updateCategory(
  userId: string,
  categoryId: string,
  input: CategoryUpdateData,
) {
  return db.transaction(async (tx) => {
    const category = await tx.orm.public.Category
      .where({ id: categoryId, userId })
      .forUpdate()
      .first();
    if (!category) return null;

    if (input.type && input.type !== category.type) {
      const { totalItems } = await tx.orm.public.Transaction
        .where({ categoryId, deletedAt: null })
        .aggregate((aggregate) => ({ totalItems: aggregate.count() }));
      if (totalItems > 0) throw new CategoryTypeInUseError();
    }

    return tx.orm.public.Category
      .where({ id: categoryId, userId })
      .updateFirst({ ...input, updatedAt: new Date() });
  });
}

export function deleteCategory(userId: string, categoryId: string) {
  return categoryRepository.deleteById(userId, categoryId);
}
