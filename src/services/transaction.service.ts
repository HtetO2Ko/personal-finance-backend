import BigNumber from "bignumber.js";
import { db } from "../prisma/db.js";
import { createAccountRepository } from "../repositories/account.repository.js";
import { transactionRepository } from "../repositories/transaction.repository.js";
import type {
  TransactionCreateData,
  TransactionListFilters,
  TransactionUpdateData,
} from "../types/transaction.types.js";
import type { TransactionType } from "../types/category.types.js";
import { paginationMetadata } from "../utils/paginate.js";

export class InvalidTransactionReferenceError extends Error {
  constructor() {
    super("Transaction account and category must belong to the authenticated user, and savings goals require a SAVING category");
    this.name = "InvalidTransactionReferenceError";
  }
}

export class InsufficientAccountBalanceError extends Error {
  constructor() {
    super("The account does not have enough balance for this transaction");
    this.name = "InsufficientAccountBalanceError";
  }
}

async function lockCategory(orm: typeof db.orm, userId: string, categoryId: string) {
  return orm.public.Category.where({ id: categoryId, userId }).forUpdate().first();
}

type LockedCategory = NonNullable<Awaited<ReturnType<typeof lockCategory>>>;
type AccountRepository = ReturnType<typeof createAccountRepository>;
type LockedAccount = NonNullable<
  Awaited<ReturnType<AccountRepository["findByIdForUpdate"]>>
>;

function balanceEffect(amount: { toString(): string }, type: TransactionType) {
  const value = new BigNumber(amount.toString());
  return type === "INCOME" ? value : value.negated();
}

function ensureSufficientBalance(balance: BigNumber, effect: BigNumber) {
  if (effect.isNegative() && balance.plus(effect).isNegative()) {
    throw new InsufficientAccountBalanceError();
  }
}

async function setAccountBalance(
  repository: ReturnType<typeof createAccountRepository>,
  userId: string,
  accountId: string,
  balance: BigNumber,
) {
  const account = await repository.updateCurrentBalance(userId, accountId, balance);
  if (!account) throw new InvalidTransactionReferenceError();
}

export async function createTransaction(userId: string, input: TransactionCreateData) {
  return db.transaction(async (tx) => {
    const category = await lockCategory(tx.orm, userId, input.categoryId);
    if (!category || (input.savingsGoalId && category.type !== "SAVING")) {
      throw new InvalidTransactionReferenceError();
    }

    const accounts = createAccountRepository(tx.orm);
    const account = await accounts.findByIdForUpdate(userId, input.accountId);
    if (!account) throw new InvalidTransactionReferenceError();

    const effect = balanceEffect(input.amount, category.type);
    const currentBalance = new BigNumber(account.currentBalance.toString());
    ensureSufficientBalance(currentBalance, effect);

    const transaction = await tx.orm.public.Transaction.create({
      ...input,
      userId,
    });
    await setAccountBalance(accounts, userId, input.accountId, currentBalance.plus(effect));

    return transaction;
  });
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
  return db.transaction(async (tx) => {
    const transaction = await tx.orm.public.Transaction
      .where({ id: transactionId, userId, deletedAt: null })
      .forUpdate()
      .first();
    if (!transaction) return null;

    const accounts = createAccountRepository(tx.orm);
    const newAccountId = input.accountId ?? transaction.accountId;
    const newCategoryId = input.categoryId ?? transaction.categoryId;
    const categoryIds = [...new Set([transaction.categoryId, newCategoryId])].sort();
    const categories = new Map<string, LockedCategory>();
    for (const categoryId of categoryIds) {
      const category = await lockCategory(tx.orm, userId, categoryId);
      if (!category) throw new InvalidTransactionReferenceError();
      categories.set(categoryId, category);
    }

    const oldCategory = categories.get(transaction.categoryId);
    const newCategory = categories.get(newCategoryId);
    if (!oldCategory || !newCategory) throw new InvalidTransactionReferenceError();

    const savingsGoalId = input.savingsGoalId === undefined
      ? transaction.savingsGoalId
      : input.savingsGoalId;
    if (savingsGoalId && newCategory.type !== "SAVING") {
      throw new InvalidTransactionReferenceError();
    }

    const accountIds = [...new Set([transaction.accountId, newAccountId])].sort();
    const lockedAccounts = new Map<string, LockedAccount>();
    for (const accountId of accountIds) {
      const account = await accounts.findByIdForUpdate(userId, accountId);
      if (!account) throw new InvalidTransactionReferenceError();
      lockedAccounts.set(accountId, account);
    }

    const oldAccount = lockedAccounts.get(transaction.accountId);
    const newAccount = lockedAccounts.get(newAccountId);
    if (!oldAccount || !newAccount) throw new InvalidTransactionReferenceError();

    const oldEffect = balanceEffect(transaction.amount, oldCategory.type);
    const newAmount = input.amount ?? new BigNumber(transaction.amount.toString());
    const newEffect = balanceEffect(newAmount, newCategory.type);

    if (transaction.accountId === newAccountId) {
      const currentBalance = new BigNumber(oldAccount.currentBalance.toString());
      const balanceBeforeReplacement = currentBalance.minus(oldEffect);
      if (newEffect.isNegative() && newEffect.isLessThan(oldEffect)) {
        ensureSufficientBalance(balanceBeforeReplacement, newEffect);
      }
      const balance = balanceBeforeReplacement.plus(newEffect);
      if (!balance.isEqualTo(oldAccount.currentBalance.toString())) {
        await setAccountBalance(accounts, userId, newAccountId, balance);
      }
    } else {
      const newAccountBalance = new BigNumber(newAccount.currentBalance.toString());
      ensureSufficientBalance(newAccountBalance, newEffect);
      await setAccountBalance(
        accounts,
        userId,
        transaction.accountId,
        new BigNumber(oldAccount.currentBalance.toString()).minus(oldEffect),
      );
      await setAccountBalance(
        accounts,
        userId,
        newAccountId,
        newAccountBalance.plus(newEffect),
      );
    }

    return tx.orm.public.Transaction
      .where({ id: transactionId, userId, deletedAt: null })
      .updateFirst({ ...input, updatedAt: new Date() });
  });
}

export async function deleteTransaction(userId: string, transactionId: string) {
  return db.transaction(async (tx) => {
    const transaction = await tx.orm.public.Transaction
      .where({ id: transactionId, userId, deletedAt: null })
      .forUpdate()
      .first();
    if (!transaction) return null;

    const category = await lockCategory(tx.orm, userId, transaction.categoryId);
    if (!category) throw new InvalidTransactionReferenceError();

    const accounts = createAccountRepository(tx.orm);
    const account = await accounts.findByIdForUpdate(userId, transaction.accountId);
    if (!account) throw new InvalidTransactionReferenceError();

    const currentBalance = new BigNumber(account.currentBalance.toString())
      .minus(balanceEffect(transaction.amount, category.type));
    await setAccountBalance(accounts, userId, transaction.accountId, currentBalance);

    return tx.orm.public.Transaction
      .where({ id: transactionId, userId, deletedAt: null })
      .updateFirst({ deletedAt: new Date(), updatedAt: new Date() });
  });
}
