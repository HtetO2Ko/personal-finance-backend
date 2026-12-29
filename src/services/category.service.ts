import { categoryRepository } from "../repositories/category.repository.js";
import type {
  CategoryCreateData,
  CategoryUpdateData,
} from "../types/category.types.js";
import {
  paginationMetadata,
  paginationOffset,
} from "../utils/paginate.js";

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

export function updateCategory(
  userId: string,
  categoryId: string,
  input: CategoryUpdateData,
) {
  return categoryRepository.updateById(userId, categoryId, input);
}

export function deleteCategory(userId: string, categoryId: string) {
  return categoryRepository.deleteById(userId, categoryId);
}
