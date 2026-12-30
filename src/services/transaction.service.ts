import { accountRepository } from "../repositories/account.repository.js";
import { categoryRepository } from "../repositories/category.repository.js";
import { transactionRepository } from "../repositories/transaction.repository.js";
import type {
  TransactionCreateData,
  TransactionListFilters,
  TransactionUpdateData,
} from "../types/transaction.types.js";
import { paginationMetadata } from "../utils/paginate.js";

export class InvalidTransactionReferenceError extends Error {
  constructor() {
    super("Transaction references must belong to the authenticated user and savings goals require a SAVING category");
    this.name = "InvalidTransactionReferenceError";
  }
}

async function validateReferences(
  userId: string,
  input: Pick<TransactionCreateData, "accountId" | "categoryId" | "savingsGoalId">,
) {
  const [account, category] = await Promise.all([
    accountRepository.findById(userId, input.accountId),
    categoryRepository.findById(userId, input.categoryId),
  ]);

  if (!account || !category) {
    throw new InvalidTransactionReferenceError();
  }
  if (input.savingsGoalId && category.type !== "SAVING") {
    throw new InvalidTransactionReferenceError();
  }
}

export async function createTransaction(userId: string, input: TransactionCreateData) {
  await validateReferences(userId, input);
  return transactionRepository.create(userId, input);
}

export async function listTransactions(
  userId: string,
  filters: TransactionListFilters,
) {
  const { transactions, totalItems } = await transactionRepository.listByUser(userId, filters);

  return {
    transactions,
    pagination: paginationMetadata(filters.page, filters.limit, totalItems),
  };
}

export async function updateTransaction(
  userId: string,
  transactionId: string,
  input: TransactionUpdateData,
) {
  const transaction = await transactionRepository.findById(userId, transactionId);
  if (!transaction) return null;

  const updatedFields = { ...transaction, ...input };
  await validateReferences(userId, updatedFields);
  return transactionRepository.updateById(userId, transactionId, input);
}

export function deleteTransaction(userId: string, transactionId: string) {
  return transactionRepository.softDeleteById(userId, transactionId);
}
