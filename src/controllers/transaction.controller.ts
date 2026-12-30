import type { NextFunction, Request, Response } from "express";
import {
  createTransaction,
  deleteTransaction,
  InsufficientAccountBalanceError,
  InvalidTransactionReferenceError,
  listTransactions,
  updateTransaction,
} from "../services/transaction.service.js";
import {
  createTransactionSchema,
  listTransactionsSchema,
  updateTransactionSchema,
} from "../validators/transaction.validator.js";
import { errorResponse, successResponse } from "../utils/api-response.js";

function invalidInputResponse(
  res: Response,
  message: string,
  issues: { message: string }[],
) {
  return errorResponse(res, message, issues.map((issue) => issue.message).join(", "), 400);
}

function getTransactionId(req: Request, res: Response) {
  const transactionId = req.params["id"];
  if (typeof transactionId !== "string" || !transactionId) {
    errorResponse(res, "Invalid transaction id", "A valid transaction id is required", 400);
    return null;
  }

  return transactionId;
}

function invalidReferenceResponse(res: Response) {
  return errorResponse(
    res,
    "Invalid transaction reference",
    "Account and category must belong to the authenticated user, and savings goals can only be used with SAVING categories",
    400,
  );
}

function insufficientBalanceResponse(res: Response) {
  return errorResponse(
    res,
    "Insufficient account balance",
    "The account balance is not enough for this transaction",
    409,
  );
}

export async function list(req: Request, res: Response, next: NextFunction) {
  const parsedQuery = listTransactionsSchema.safeParse(req.query);
  if (!parsedQuery.success) {
    return invalidInputResponse(res, "Invalid transaction filters", parsedQuery.error.issues);
  }

  try {
    const result = await listTransactions(req.auth!.userId, parsedQuery.data);
    return successResponse(res, "Transactions retrieved successfully", result);
  } catch (error) {
    return next(error);
  }
}

export async function create(req: Request, res: Response, next: NextFunction) {
  const parsedBody = createTransactionSchema.safeParse(req.body);
  if (!parsedBody.success) {
    return invalidInputResponse(res, "Invalid request body", parsedBody.error.issues);
  }

  try {
    const transaction = await createTransaction(req.auth!.userId, parsedBody.data);
    return successResponse(res, "Transaction created successfully", transaction, 201);
  } catch (error) {
    if (error instanceof InsufficientAccountBalanceError) {
      return insufficientBalanceResponse(res);
    }
    if (error instanceof InvalidTransactionReferenceError) {
      return invalidReferenceResponse(res);
    }

    return next(error);
  }
}

export async function update(req: Request, res: Response, next: NextFunction) {
  const parsedBody = updateTransactionSchema.safeParse(req.body);
  if (!parsedBody.success) {
    return invalidInputResponse(res, "Invalid request body", parsedBody.error.issues);
  }
  const transactionId = getTransactionId(req, res);
  if (!transactionId) return;

  try {
    const transaction = await updateTransaction(
      req.auth!.userId,
      transactionId,
      parsedBody.data,
    );
    if (!transaction) {
      return errorResponse(res, "Transaction not found", "The requested transaction does not exist", 404);
    }

    return successResponse(res, "Transaction updated successfully", transaction);
  } catch (error) {
    if (error instanceof InsufficientAccountBalanceError) {
      return insufficientBalanceResponse(res);
    }
    if (error instanceof InvalidTransactionReferenceError) {
      return invalidReferenceResponse(res);
    }

    return next(error);
  }
}

export async function remove(req: Request, res: Response, next: NextFunction) {
  const transactionId = getTransactionId(req, res);
  if (!transactionId) return;

  try {
    const transaction = await deleteTransaction(req.auth!.userId, transactionId);
    if (!transaction) {
      return errorResponse(res, "Transaction not found", "The requested transaction does not exist", 404);
    }

    return successResponse(res, "Transaction deleted successfully", transaction);
  } catch (error) {
    return next(error);
  }
}
