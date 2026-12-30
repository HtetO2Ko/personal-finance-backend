import BigNumber from "bignumber.js";
import { db } from "../prisma/db.js";
import {
  accountRepository,
  createAccountRepository,
} from "../repositories/account.repository.js";
import type {
  AccountCreateData,
  AccountUpdateData,
} from "../types/account.types.js";
import {
  paginationMetadata,
  paginationOffset,
} from "../utils/paginate.js";

export function createAccount(userId: string, input: AccountCreateData) {
  return accountRepository.create(userId, input);
}

export async function listAccounts(userId: string, page: number, limit: number) {
  const { accounts, totalItems } = await accountRepository.listByUser(
    userId,
    paginationOffset(page, limit),
    limit,
  );

  return {
    accounts,
    pagination: paginationMetadata(page, limit, totalItems),
  };
}

export function getAccount(userId: string, accountId: string) {
  return accountRepository.findById(userId, accountId);
}

export function updateAccount(
  userId: string,
  accountId: string,
  input: AccountUpdateData,
) {
  const openingBalance = input.openingBalance;
  if (openingBalance === undefined) {
    return accountRepository.updateById(userId, accountId, input);
  }

  return db.transaction(async (tx) => {
    const repository = createAccountRepository(tx.orm);
    const account = await repository.findByIdForUpdate(userId, accountId);
    if (!account) return null;

    const openingBalanceDelta = openingBalance.minus(
      new BigNumber(account.openingBalance.toString()),
    );
    const currentBalance = new BigNumber(account.currentBalance.toString())
      .plus(openingBalanceDelta);

    return repository.updateById(userId, accountId, {
      ...input,
      currentBalance,
    });
  });
}

export function deleteAccount(userId: string, accountId: string) {
  return accountRepository.deleteById(userId, accountId);
}
