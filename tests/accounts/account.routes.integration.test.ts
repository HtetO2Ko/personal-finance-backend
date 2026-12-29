import {
  describe,
  expect,
  it,
} from "vitest";
import {
  apiUrl,
  generateAccessToken,
  persistence,
  post,
  useHttpTestSetup,
} from "../helpers/http-test-setup.js";

describe("account HTTP routes", () => {
  useHttpTestSetup();

  it("creates, paginates, reads, updates, and deletes the authenticated user's accounts", async () => {
    persistence.users.push({
      id: "account-owner",
      role: "CLIENT",
      isActive: true,
      deletedAt: null,
    });
    const headers = {
      authorization: `Bearer ${generateAccessToken("account-owner", "CLIENT")}`,
    };

    const checking = await post("/api/accounts", {
      name: "Checking",
      type: "BANK",
      currency: "usd",
      openingBalance: "1200.50",
      userId: "attacker-selected-user",
    }, headers);
    const savings = await post("/api/accounts", {
      name: "Savings",
      type: "CASH",
    }, headers);

    expect(checking.status).toBe(201);
    expect(checking.body.data?.["userId"]).toBe("account-owner");
    expect(checking.body.data?.["currency"]).toBe("USD");
    expect(savings.status).toBe(201);

    await persistence.accountModel.create({
      userId: "another-user",
      name: "Private account",
      type: "CASH",
    });

    const page = await fetch(apiUrl("/api/accounts?page=1&limit=1"), { headers });
    const pageBody = await page.json() as {
      data: {
        accounts: Array<Record<string, unknown>>;
        pagination: Record<string, unknown>;
      };
    };
    expect(page.status).toBe(200);
    expect(pageBody.data.accounts).toHaveLength(1);
    expect(pageBody.data.pagination).toMatchObject({
      page: 1,
      limit: 1,
      totalItems: 2,
      totalPages: 2,
      hasNextPage: true,
    });

    const accountId = String(checking.body.data?.["id"]);
    expect((await fetch(apiUrl(`/api/accounts/${accountId}`), { headers })).status).toBe(200);

    const updated = await fetch(apiUrl(`/api/accounts/${accountId}`), {
      method: "PATCH",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify({ name: "Updated Checking" }),
    });
    expect(updated.status).toBe(200);
    expect((await updated.json()).data.name).toBe("Updated Checking");

    expect((await fetch(apiUrl(`/api/accounts/${accountId}`), {
      method: "DELETE",
      headers,
    })).status).toBe(200);
    expect((await fetch(apiUrl(`/api/accounts/${accountId}`), { headers })).status).toBe(404);
    expect((await fetch(apiUrl("/api/accounts/test-account-3"), { headers })).status).toBe(404);
  });

  it("requires authentication and rejects invalid pagination and account input", async () => {
    expect((await fetch(apiUrl("/api/accounts"))).status).toBe(401);

    persistence.users.push({
      id: "account-user",
      role: "CLIENT",
      isActive: true,
      deletedAt: null,
    });
    const headers = {
      authorization: `Bearer ${generateAccessToken("account-user", "CLIENT")}`,
    };

    expect((await fetch(apiUrl("/api/accounts?limit=101"), { headers })).status).toBe(400);
    expect((await post("/api/accounts", {
      name: "",
      type: "UNSUPPORTED",
    }, headers)).status).toBe(400);
    expect((await post("/api/accounts", {
      name: "Invalid balance",
      type: "CASH",
      openingBalance: "1.234",
    }, headers)).status).toBe(400);
  });
});
