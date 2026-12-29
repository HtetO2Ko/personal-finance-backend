import { db } from "../prisma/db.js";
import type {
  AccountCreateData,
  AccountUpdateData,
} from "../types/account.types.js";

export const accountRepository = {
  create(userId: string, input: AccountCreateData) {
    return db.orm.public.Account.create({
      ...input,
      userId,
    });
  },

  async listByUser(userId: string, offset: number, limit: number) {
    const [accounts, count] = await Promise.all([
      db.orm.public.Account
        .where({ userId })
        .orderBy([
          (account) => account.createdAt.desc(),
          (account) => account.id.desc(),
        ])
        .limit(limit)
        .offset(offset)
        .all(),
      db.orm.public.Account
        .where({ userId })
        .aggregate((aggregate) => ({ totalItems: aggregate.count() })),
    ]);

    return { accounts, totalItems: count.totalItems };
  },

  findById(userId: string, accountId: string) {
    return db.orm.public.Account.first({ id: accountId, userId });
  },

  updateById(userId: string, accountId: string, input: AccountUpdateData) {
    return db.orm.public.Account
      .where({ id: accountId, userId })
      .updateFirst(input);
  },

  deleteById(userId: string, accountId: string) {
    return db.orm.public.Account
      .where({ id: accountId, userId })
      .deleteFirst();
  },
};
