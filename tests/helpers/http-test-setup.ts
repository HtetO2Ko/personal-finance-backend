import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import {
  afterAll,
  beforeAll,
  beforeEach,
  vi,
} from "vitest";

const persistence = vi.hoisted(() => {
  const users: Array<Record<string, unknown>> = [];
  const accounts: Array<Record<string, unknown>> = [];
  const categories: Array<Record<string, unknown>> = [];
  const transactions: Array<Record<string, unknown>> = [];

  const matches = (
    row: Record<string, unknown>,
    where: Record<string, unknown>,
  ) => Object.entries(where).every(([key, value]) => row[key] === value);

  type MockOrder = { field: string; direction: "asc" | "desc" };
  type MockPredicateField = {
    eq(value: unknown): boolean;
    gt(value: unknown): boolean;
    gte(value: unknown): boolean;
    lt(value: unknown): boolean;
    lte(value: unknown): boolean;
    ilike(pattern: string): boolean;
    asc(): MockOrder;
    desc(): MockOrder;
  };
  type MockPredicate = Record<string, unknown>;
  type MockFilter = Record<string, unknown> | ((model: MockPredicate) => unknown);

  function compareValues(left: unknown, right: unknown) {
    const leftValue = left instanceof Date ? left.getTime() : left;
    const rightValue = right instanceof Date ? right.getTime() : right;
    if (typeof leftValue === "number" && typeof rightValue === "number") {
      return leftValue - rightValue;
    }
    if (typeof leftValue === "string" && typeof rightValue === "string") {
      return leftValue.localeCompare(rightValue);
    }
    return leftValue === rightValue ? 0 : -1;
  }

  function createPredicate(row: Record<string, unknown>): MockPredicate {
    return new Proxy({}, {
      get: (_target, field: string) => {
        if (field === "category") {
          const category = categories.find((item) => item["id"] === row["categoryId"]);
          return {
            some: (predicate: (model: MockPredicate) => unknown) =>
              category ? Boolean(predicate(createPredicate(category))) : false,
          };
        }

        const value = row[field];
        return {
          eq: (expected: unknown) => compareValues(value, expected) === 0,
          gt: (expected: unknown) => compareValues(value, expected) > 0,
          gte: (expected: unknown) => compareValues(value, expected) >= 0,
          lt: (expected: unknown) => compareValues(value, expected) < 0,
          lte: (expected: unknown) => compareValues(value, expected) <= 0,
          ilike: (pattern: string) => {
            if (typeof value !== "string") return false;
            const search = pattern
              .replace(/\\([\\%_])/g, "$1")
              .replace(/^%|%$/g, "");
            return value.toLowerCase().includes(search.toLowerCase());
          },
          asc: () => ({ field, direction: "asc" as const }),
          desc: () => ({ field, direction: "desc" as const }),
        };
      },
    });
  }

  function matchesFilter(row: Record<string, unknown>, filter: MockFilter) {
    return typeof filter === "function"
      ? Boolean(filter(createPredicate(row)))
      : matches(row, filter);
  }

  const userFirst = vi.fn(async (where: Record<string, unknown>) =>
    users.find((user) => matches(user, where)) ?? null
  );
  const userCreate = vi.fn(async (input: Record<string, unknown>) => {
    const user = {
      ...input,
      id: `test-user-${users.length + 1}`,
      baseCurrency: "MMK",
      isActive: true,
      createdAt: new Date(),
      deletedAt: null,
    };
    users.push(user);
    return user;
  });

  function createModel(
    rows: Array<Record<string, unknown>>,
    prefix: string,
    defaults: (input: Record<string, unknown>, index: number) => Record<string, unknown>,
  ) {
    const first = vi.fn(async (where: Record<string, unknown>) =>
      rows.find((row) => matches(row, where)) ?? null
    );
    const create = vi.fn(async (input: Record<string, unknown>) => {
      const index = rows.length;
      const row = {
        ...input,
        id: `test-${prefix}-${index + 1}`,
        ...defaults(input, index),
      };
      rows.push(row);
      return row;
    });
    function createCollection(matchingRows: Array<Record<string, unknown>>) {
      let offset = 0;
      let limit = Number.POSITIVE_INFINITY;
      let order: MockOrder[] = [];

      const collection = {
        where: vi.fn((filter: MockFilter) =>
          createCollection(matchingRows.filter((row) => matchesFilter(row, filter)))
        ),
        first: vi.fn(async () => matchingRows[0] ?? null),
        forUpdate: vi.fn(() => collection),
        orderBy: vi.fn((sorters: Array<(model: MockPredicate) => MockOrder>) => {
          order = sorters.map((sorter) => sorter(createPredicate({})));
          return collection;
        }),
        limit: vi.fn((value: number) => {
          limit = value;
          return collection;
        }),
        offset: vi.fn((value: number) => {
          offset = value;
          return collection;
        }),
        all: vi.fn(async () =>
          [...matchingRows]
            .sort((left, right) => {
              if (order.length === 0) {
                return new Date(right["createdAt"] as Date).getTime() -
                  new Date(left["createdAt"] as Date).getTime();
              }

              for (const item of order) {
                const comparison = compareValues(left[item.field], right[item.field]);
                if (comparison !== 0) {
                  return item.direction === "desc" ? -comparison : comparison;
                }
              }
              return 0;
            })
            .slice(offset, offset + limit)
        ),
        aggregate: vi.fn(async () => ({ totalItems: matchingRows.length })),
        updateFirst: vi.fn(async (input: Record<string, unknown>) => {
          const row = matchingRows[0];
          if (!row) return null;
          Object.assign(row, input, { updatedAt: new Date() });
          return row;
        }),
        deleteFirst: vi.fn(async () => {
          const row = matchingRows[0];
          if (!row) return null;
          rows.splice(rows.indexOf(row), 1);
          return row;
        }),
      };

      return collection;
    }

    const where = vi.fn((filter: MockFilter) =>
      createCollection(rows.filter((row) => matchesFilter(row, filter)))
    );

    return { first, create, where };
  }

  const accountModel = createModel(accounts, "account", (input, index) => ({
    currency: input["currency"] ?? "MMK",
    openingBalance: input["openingBalance"] ?? 0,
    currentBalance: input["currentBalance"] ?? input["openingBalance"] ?? 0,
    isActive: true,
    createdAt: new Date(Date.now() + index),
    updatedAt: new Date(),
  }));
  const categoryModel = createModel(categories, "category", (input, index) => ({
    remark: input["remark"] ?? null,
    isActive: true,
    createdAt: new Date(Date.now() + index),
    updatedAt: new Date(),
  }));
  const transactionModel = createModel(transactions, "transaction", (input, index) => ({
    title: input["title"] ?? null,
    savingsGoalId: input["savingsGoalId"] ?? null,
    remark: input["remark"] ?? null,
    deletedAt: null,
    createdAt: new Date(Date.now() + index),
    updatedAt: new Date(),
  }));

  const userModel = { first: userFirst, create: userCreate };
  const orm = {
    public: {
      User: userModel,
      Account: accountModel,
      Category: categoryModel,
      Transaction: transactionModel,
    },
  };
  const transactionContext = {
    orm,
    raw: {
      sql: vi.fn(() => ({
        returnsRow: vi.fn(() => ({
          build: vi.fn(() => ({ kind: "mock-lock-query" })),
        })),
      })),
    },
    query: vi.fn(async () => [{ acquired: true }]),
  };
  const transaction = vi.fn(
    async (callback: (tx: typeof transactionContext) => Promise<unknown>) =>
      callback(transactionContext),
  );

  return {
    users,
    accounts,
    categories,
    transactions,
    userModel,
    accountModel,
    categoryModel,
    transactionModel,
    transaction,
    transactionContext,
  };
});

export { persistence };

vi.mock("../../src/prisma/db.js", () => ({
  db: {
    orm: {
      public: {
        User: persistence.userModel,
        Account: persistence.accountModel,
        Category: persistence.categoryModel,
        Transaction: persistence.transactionModel,
      },
    },
    transaction: persistence.transaction,
  },
}));

process.env.JWT_SECRET = "unit-and-integration-tests-only-secret";
delete process.env.ADMIN_BOOTSTRAP_SECRET;

const { default: app } = await import("../../src/app.js");
const { generateAccessToken } = await import("../../src/utils/jwt.util.js");

export { generateAccessToken };

export interface ApiResponse {
  success: boolean;
  message: string;
  data: Record<string, unknown> | null;
  error: string | null;
}

let server: Server;
let baseUrl: string;

export function useHttpTestSetup() {
  beforeAll(async () => {
    server = app.listen(0, "127.0.0.1");
    await new Promise<void>((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });

    const address = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  });

  beforeEach(() => {
    persistence.users.length = 0;
    persistence.accounts.length = 0;
    persistence.categories.length = 0;
    persistence.transactions.length = 0;
    persistence.userModel.first.mockClear();
    persistence.userModel.create.mockClear();
    persistence.accountModel.first.mockClear();
    persistence.accountModel.create.mockClear();
    persistence.accountModel.where.mockClear();
    persistence.categoryModel.first.mockClear();
    persistence.categoryModel.create.mockClear();
    persistence.categoryModel.where.mockClear();
    persistence.transactionModel.first.mockClear();
    persistence.transactionModel.create.mockClear();
    persistence.transactionModel.where.mockClear();
    persistence.transaction.mockClear();
    persistence.transactionContext.query.mockClear();
    delete process.env.ADMIN_BOOTSTRAP_SECRET;
  });
}

export function apiUrl(path: string) {
  return `${baseUrl}${path}`;
}

export async function post(
  path: string,
  body: unknown,
  headers: Record<string, string> = {},
) {
  const response = await fetch(apiUrl(path), {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...headers,
    },
    body: JSON.stringify(body),
  });

  return {
    status: response.status,
    body: (await response.json()) as ApiResponse,
  };
}
