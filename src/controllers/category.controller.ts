import type { NextFunction, Request, Response } from "express";
import { SqlQueryError } from "@prisma/orm-family-sql/errors";
import {
  createCategorySchema,
  updateCategorySchema,
} from "../validators/category.validator.js";
import {
  CategoryTypeInUseError,
  createCategory,
  deleteCategory,
  getCategory,
  listCategories,
  updateCategory,
} from "../services/category.service.js";
import { paginationSchema } from "../utils/paginate.js";
import { errorResponse, successResponse } from "../utils/api-response.js";

function invalidInputResponse(
  res: Response,
  message: string,
  issues: { message: string }[],
) {
  return errorResponse(res, message, issues.map((issue) => issue.message).join(", "), 400);
}

function getAuthenticatedUserId(req: Request) {
  return req.auth!.userId;
}

function getCategoryId(req: Request, res: Response) {
  const categoryId = req.params["id"];
  if (typeof categoryId !== "string" || !categoryId) {
    errorResponse(res, "Invalid category id", "A valid category id is required", 400);
    return null;
  }

  return categoryId;
}

function duplicateCategoryResponse(res: Response) {
  return errorResponse(
    res,
    "Category already exists",
    "A category with this name and type already exists",
    409,
  );
}

export async function create(req: Request, res: Response, next: NextFunction) {
  const parsedBody = createCategorySchema.safeParse(req.body);
  if (!parsedBody.success) {
    return invalidInputResponse(res, "Invalid request body", parsedBody.error.issues);
  }

  try {
    const category = await createCategory(getAuthenticatedUserId(req), parsedBody.data);
    return successResponse(res, "Category created successfully", category, 201);
  } catch (error) {
    if (SqlQueryError.is(error) && error.sqlState === "23505") {
      return duplicateCategoryResponse(res);
    }

    return next(error);
  }
}

export async function list(req: Request, res: Response, next: NextFunction) {
  const parsedPagination = paginationSchema.safeParse(req.query);
  if (!parsedPagination.success) {
    return invalidInputResponse(res, "Invalid pagination parameters", parsedPagination.error.issues);
  }

  try {
    const result = await listCategories(
      getAuthenticatedUserId(req),
      parsedPagination.data.page,
      parsedPagination.data.limit,
    );
    return successResponse(res, "Categories retrieved successfully", result);
  } catch (error) {
    return next(error);
  }
}

export async function get(req: Request, res: Response, next: NextFunction) {
  const categoryId = getCategoryId(req, res);
  if (!categoryId) return;

  try {
    const category = await getCategory(getAuthenticatedUserId(req), categoryId);
    if (!category) {
      return errorResponse(res, "Category not found", "The requested category does not exist", 404);
    }

    return successResponse(res, "Category retrieved successfully", category);
  } catch (error) {
    return next(error);
  }
}

export async function update(req: Request, res: Response, next: NextFunction) {
  const parsedBody = updateCategorySchema.safeParse(req.body);
  if (!parsedBody.success) {
    return invalidInputResponse(res, "Invalid request body", parsedBody.error.issues);
  }
  const categoryId = getCategoryId(req, res);
  if (!categoryId) return;

  try {
    const category = await updateCategory(
      getAuthenticatedUserId(req),
      categoryId,
      parsedBody.data,
    );
    if (!category) {
      return errorResponse(res, "Category not found", "The requested category does not exist", 404);
    }

    return successResponse(res, "Category updated successfully", category);
  } catch (error) {
    if (error instanceof CategoryTypeInUseError) {
      return errorResponse(
        res,
        "Category type is in use",
        "A category's type cannot change while active transactions reference it",
        409,
      );
    }
    if (SqlQueryError.is(error) && error.sqlState === "23505") {
      return duplicateCategoryResponse(res);
    }

    return next(error);
  }
}

export async function remove(req: Request, res: Response, next: NextFunction) {
  const categoryId = getCategoryId(req, res);
  if (!categoryId) return;

  try {
    const category = await deleteCategory(getAuthenticatedUserId(req), categoryId);
    if (!category) {
      return errorResponse(res, "Category not found", "The requested category does not exist", 404);
    }

    return successResponse(res, "Category deleted successfully", category);
  } catch (error) {
    return next(error);
  }
}
