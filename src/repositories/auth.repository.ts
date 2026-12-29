import { db } from "../prisma/db.js";
import type { UserRole } from "../types/auth.types.js";

interface NewUser {
  username: string;
  fullName: string;
  phoneNumber: string;
  password: string;
  role: UserRole;
}

function createAuthRepository(orm: typeof db.orm) {
  return {
    findByUsername(username: string) {
      return orm.public.User.first({ username });
    },

    findByPhoneNumber(phoneNumber: string) {
      return orm.public.User.first({ phoneNumber });
    },

    findById(userId: string) {
      return orm.public.User.first({ id: userId });
    },

    findByRole(role: UserRole) {
      return orm.public.User.first({ role });
    },

    create(input: NewUser) {
      return orm.public.User.create(input);
    },
  };
}

export type AuthUserRepository = ReturnType<typeof createAuthRepository>;

const userRepository = createAuthRepository(db.orm);

export const authRepository = {
  ...userRepository,

  async withBootstrapTransaction<T>(
    callback: (repository: AuthUserRepository) => Promise<T>,
  ) {
    return db.transaction(async (tx) => {
      await tx.query(
        tx.raw.sql`SELECT pg_advisory_xact_lock(710029, 1) IS NOT NULL AS acquired`
          .returnsRow({ acquired: "pg/bool@1" })
          .build(),
      );

      return callback(createAuthRepository(tx.orm));
    });
  },
};
