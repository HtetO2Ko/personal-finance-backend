import type { NextFunction, Request, Response } from "express";
import { SqlQueryError } from "@prisma/orm-family-sql/errors";
import {
  createAccountSchema,
  updateAccountSchema,
} from "../validators/account.validator.js";
import {
  createAccount,
  deleteAccount,
  getAccount,
  listAccounts,
  updateAccount,
} from "../services/account.service.js";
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

function getAccountId(req: Request, res: Response) {
  const accountId = req.params["id"];
  if (typeof accountId !== "string" || !accountId) {
    errorResponse(res, "Invalid account id", "A valid account id is required", 400);
    return null;
  }

  return accountId;
}

export async function create(req: Request, res: Response, next: NextFunction) {
  const parsedBody = createAccountSchema.safeParse(req.body);
  if (!parsedBody.success) {
    return invalidInputResponse(res, "Invalid request body", parsedBody.error.issues);
  }

  try {
    const account = await createAccount(getAuthenticatedUserId(req), parsedBody.data);
    return successResponse(res, "Account created successfully", account, 201);
  } catch (error) {
    if (SqlQueryError.is(error) && error.sqlState === "23505") {
      return errorResponse(res, "Account already exists", "An account with this name already exists", 409);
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
    const result = await listAccounts(
      getAuthenticatedUserId(req),
      parsedPagination.data.page,
      parsedPagination.data.limit,
    );
    return successResponse(res, "Accounts retrieved successfully", result);
  } catch (error) {
    return next(error);
  }
}

export async function get(req: Request, res: Response, next: NextFunction) {
  const accountId = getAccountId(req, res);
  if (!accountId) return;

  try {
    const account = await getAccount(getAuthenticatedUserId(req), accountId);
    if (!account) {
      return errorResponse(res, "Account not found", "The requested account does not exist", 404);
    }

    return successResponse(res, "Account retrieved successfully", account);
  } catch (error) {
    return next(error);
  }
}

export async function update(req: Request, res: Response, next: NextFunction) {
  const parsedBody = updateAccountSchema.safeParse(req.body);
  if (!parsedBody.success) {
    return invalidInputResponse(res, "Invalid request body", parsedBody.error.issues);
  }
  const accountId = getAccountId(req, res);
  if (!accountId) return;

  try {
    const account = await updateAccount(
      getAuthenticatedUserId(req),
      accountId,
      parsedBody.data,
    );
    if (!account) {
      return errorResponse(res, "Account not found", "The requested account does not exist", 404);
    }

    return successResponse(res, "Account updated successfully", account);
  } catch (error) {
    if (SqlQueryError.is(error) && error.sqlState === "23505") {
      return errorResponse(res, "Account already exists", "An account with this name already exists", 409);
    }

    return next(error);
  }
}

export async function remove(req: Request, res: Response, next: NextFunction) {
  const accountId = getAccountId(req, res);
  if (!accountId) return;

  try {
    const account = await deleteAccount(getAuthenticatedUserId(req), accountId);
    if (!account) {
      return errorResponse(res, "Account not found", "The requested account does not exist", 404);
    }

    return successResponse(res, "Account deleted successfully", account);
  } catch (error) {
    return next(error);
  }
}
