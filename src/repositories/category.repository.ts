import { db } from "../prisma/db.js";
import type {
  CategoryCreateData,
  CategoryUpdateData,
} from "../types/category.types.js";

export const categoryRepository = {
  create(userId: string, input: CategoryCreateData) {
    return db.orm.public.Category.create({
      ...input,
      userId,
    });
  },

  async listByUser(userId: string, offset: number, limit: number) {
    const [categories, count] = await Promise.all([
      db.orm.public.Category
        .where({ userId })
        .orderBy([
          (category) => category.createdAt.desc(),
          (category) => category.id.desc(),
        ])
        .limit(limit)
        .offset(offset)
        .all(),
      db.orm.public.Category
        .where({ userId })
        .aggregate((aggregate) => ({ totalItems: aggregate.count() })),
    ]);

    return { categories, totalItems: count.totalItems };
  },

  findById(userId: string, categoryId: string) {
    return db.orm.public.Category.first({ id: categoryId, userId });
  },

  updateById(userId: string, categoryId: string, input: CategoryUpdateData) {
    return db.orm.public.Category
      .where({ id: categoryId, userId })
      .updateFirst(input);
  },

  deleteById(userId: string, categoryId: string) {
    return db.orm.public.Category
      .where({ id: categoryId, userId })
      .deleteFirst();
  },
};
