import { accountRepository } from "../repositories/account.repository.js";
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
  return accountRepository.updateById(userId, accountId, input);
}

export function deleteAccount(userId: string, accountId: string) {
  return accountRepository.deleteById(userId, accountId);
}
