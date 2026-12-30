import BigNumber from "bignumber.js";
import { db } from "../prisma/db.js";
import type {
  AccountCreateData,
  AccountUpdateData,
} from "../types/account.types.js";

type AccountRepositoryUpdateData = AccountUpdateData & {
  currentBalance?: BigNumber;
};

export function createAccountRepository(orm: typeof db.orm) {
  return {
    create(userId: string, input: AccountCreateData) {
      return orm.public.Account.create({
        ...input,
        currentBalance: input.openingBalance ?? new BigNumber(0),
        userId,
      });
    },

    async listByUser(userId: string, offset: number, limit: number) {
      const [accounts, count] = await Promise.all([
        orm.public.Account
          .where({ userId })
          .orderBy([
            (account) => account.createdAt.desc(),
            (account) => account.id.desc(),
          ])
          .limit(limit)
          .offset(offset)
          .all(),
        orm.public.Account
          .where({ userId })
          .aggregate((aggregate) => ({ totalItems: aggregate.count() })),
      ]);

      return { accounts, totalItems: count.totalItems };
    },

    findById(userId: string, accountId: string) {
      return orm.public.Account.first({ id: accountId, userId });
    },

    findByIdForUpdate(userId: string, accountId: string) {
      return orm.public.Account
        .where({ id: accountId, userId })
        .forUpdate()
        .first();
    },

    updateById(userId: string, accountId: string, input: AccountRepositoryUpdateData) {
      return orm.public.Account
        .where({ id: accountId, userId })
        .updateFirst({ ...input, updatedAt: new Date() });
    },

    updateCurrentBalance(userId: string, accountId: string, currentBalance: BigNumber) {
      return orm.public.Account
        .where({ id: accountId, userId })
        .updateFirst({ currentBalance, updatedAt: new Date() });
    },

    deleteById(userId: string, accountId: string) {
      return orm.public.Account
        .where({ id: accountId, userId })
        .deleteFirst();
    },
  };
}

export const accountRepository = createAccountRepository(db.orm);
