import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

const persistence = vi.hoisted(() => {
  const users: Array<Record<string, unknown>> = [];

  const first = vi.fn(async (where: Record<string, unknown>) =>
    users.find((user) =>
      Object.entries(where).every(([key, value]) => user[key] === value),
    ) ?? null
  );

  const create = vi.fn(async (input: Record<string, unknown>) => {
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

  const orm = { public: { User: { first, create } } };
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
    userModel: orm.public.User,
    transaction,
    transactionContext,
  };
});

vi.mock("../src/prisma/db.js", () => ({
  db: {
    orm: {
      public: {
        User: persistence.userModel,
      },
    },
    transaction: persistence.transaction,
  },
}));

process.env.JWT_SECRET = "unit-and-integration-tests-only-secret";
delete process.env.ADMIN_BOOTSTRAP_SECRET;

const { default: app } = await import("../src/app.ts");
const { generateAccessToken } = await import("../src/utils/jwt.util.ts");

interface ApiResponse {
  success: boolean;
  message: string;
  data: Record<string, unknown> | null;
  error: string | null;
}

let server: Server;
let baseUrl: string;

async function post(
  path: string,
  body: unknown,
  headers: Record<string, string> = {},
) {
  const response = await fetch(`${baseUrl}${path}`, {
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

describe("auth HTTP routes", () => {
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
    persistence.userModel.first.mockClear();
    persistence.userModel.create.mockClear();
    persistence.transaction.mockClear();
    persistence.transactionContext.query.mockClear();
    delete process.env.ADMIN_BOOTSTRAP_SECRET;
  });

  it("serves the health route", async () => {
    const response = await fetch(`${baseUrl}/health`);
    const body = (await response.json()) as ApiResponse;

    expect(response.status).toBe(200);
    expect(body.success).toBe(true);
  });

  it("registers clients and supports login by phone number and access-token renewal", async () => {
    const registration = await post("/api/auth/register", {
      username: "alex",
      fullName: "Alex Example",
      phoneNumber: "095551234567",
      password: "pass1234",
      role: "ROOT_ADMIN",
    });

    expect(registration.status).toBe(201);
    expect(registration.body.data?.["role"]).toBe("CLIENT");

    const login = await post("/api/auth/login", {
      identifier: "095551234567",
      password: "pass1234",
    });

    expect(login.status).toBe(200);
    expect(login.body.data?.["role"]).toBe("CLIENT");
    expect(typeof login.body.data?.["refreshToken"]).toBe("string");

    const renewal = await post("/api/auth/renewAccessToken", {
      refreshToken: login.body.data?.["refreshToken"],
    });

    expect(renewal.status).toBe(200);
    expect(typeof renewal.body.data?.["accessToken"]).toBe("string");
  });

  it("returns a generic unauthorized response for invalid login credentials", async () => {
    const registration = await post("/api/auth/register", {
      username: "alex",
      fullName: "Alex Example",
      phoneNumber: "095551234567",
      password: "pass1234",
    });
    expect(registration.status).toBe(201);

    const login = await post("/api/auth/login", {
      identifier: "alex",
      password: "incorrect",
    });

    expect(login.status).toBe(401);
    expect(login.body.error).toBe("Invalid username/phone number or password");
  });

  it("requires a root-admin token to register an admin", async () => {
    persistence.users.push({
      id: "root-admin-id",
      role: "ROOT_ADMIN",
      isActive: true,
      deletedAt: null,
    });

    const body = {
      username: "manager",
      fullName: "Finance Manager",
      phoneNumber: "095557654321",
      password: "pass1234",
      userrole: "ADMIN",
    };

    const unauthorized = await post("/api/auth/registerAdmin", body);
    expect(unauthorized.status).toBe(401);

    const token = generateAccessToken("root-admin-id", "ROOT_ADMIN");
    const authorized = await post("/api/auth/registerAdmin", body, {
      authorization: `Bearer ${token}`,
    });

    expect(authorized.status).toBe(201);
    expect(authorized.body.data?.["role"]).toBe("ADMIN");
  });

  it("uses the bootstrap secret only to create the first root admin", async () => {
    const bootstrapSecret = "test-bootstrap-secret-with-at-least-32-bytes";
    process.env.ADMIN_BOOTSTRAP_SECRET = bootstrapSecret;

    const body = {
      username: "root",
      fullName: "Root Admin",
      phoneNumber: "095559876543",
      password: "pass1234",
      userrole: "ROOT_ADMIN",
    };

    const firstBootstrap = await post("/api/auth/registerAdmin", body, {
      "x-admin-bootstrap-secret": bootstrapSecret,
    });

    expect(firstBootstrap.status).toBe(201);
    expect(firstBootstrap.body.data?.["role"]).toBe("ROOT_ADMIN");
    expect(persistence.transaction).toHaveBeenCalledOnce();

    const repeatedBootstrap = await post(
      "/api/auth/registerAdmin",
      { ...body, username: "another-root", phoneNumber: "095558765432" },
      { "x-admin-bootstrap-secret": bootstrapSecret },
    );

    expect(repeatedBootstrap.status).toBe(409);
  });

  it("rejects access tokens where a refresh token is required", async () => {
    const accessToken = generateAccessToken("unknown-user", "CLIENT");
    const response = await post("/api/auth/renewAccessToken", {
      refreshToken: accessToken,
    });

    expect(response.status).toBe(401);
    expect(response.body.error).toBe("Invalid or expired refresh token");
  });
});
