import { db } from "../prisma/db.js";
import type {
  TransactionCreateData,
  TransactionListFilters,
  TransactionUpdateData,
} from "../types/transaction.types.js";

export const transactionRepository = {
  create(userId: string, input: TransactionCreateData) {
    return db.orm.public.Transaction.create({
      ...input,
      userId,
    });
  },

  async listByUser(userId: string, filters: TransactionListFilters) {
    let query = db.orm.public.Transaction.where({ userId, deletedAt: null });

    const startDate = filters.startDate;
    if (startDate) {
      query = query.where((transaction) =>
        transaction.transactionDate.gte(startDate)
      );
    }
    const endDate = filters.endDate;
    if (endDate) {
      query = query.where((transaction) =>
        filters.endDateExclusive
          ? transaction.transactionDate.lt(endDate)
          : transaction.transactionDate.lte(endDate)
      );
    }
    const title = filters.title;
    if (title) {
      const escapedTitle = title.replace(/[\\%_]/g, "\\$&");
      query = query.where((transaction) =>
        transaction.title.ilike(`%${escapedTitle}%`)
      );
    }
    if (filters.categoryId) {
      query = query.where({ categoryId: filters.categoryId });
    }
    const type = filters.type;
    if (type) {
      query = query.where((transaction) =>
        transaction.category.some((category) => category.type.eq(type))
      );
    }

    const [transactions, count] = await Promise.all([
      query
        .orderBy([
          (transaction) => transaction.transactionDate.desc(),
          (transaction) => transaction.id.desc(),
        ])
        .limit(filters.limit)
        .offset((filters.page - 1) * filters.limit)
        .all(),
      query.aggregate((aggregate) => ({ totalItems: aggregate.count() })),
    ]);

    return { transactions, totalItems: count.totalItems };
  },

  findById(userId: string, transactionId: string) {
    return db.orm.public.Transaction.first({
      id: transactionId,
      userId,
      deletedAt: null,
    });
  },

  updateById(userId: string, transactionId: string, input: TransactionUpdateData) {
    return db.orm.public.Transaction
      .where({ id: transactionId, userId, deletedAt: null })
      .updateFirst({ ...input, updatedAt: new Date() });
  },

  softDeleteById(userId: string, transactionId: string) {
    return db.orm.public.Transaction
      .where({ id: transactionId, userId, deletedAt: null })
      .updateFirst({ deletedAt: new Date(), updatedAt: new Date() });
  },
};
