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

describe("category HTTP routes", () => {
  useHttpTestSetup();

  it("creates, paginates, reads, updates, and deletes the authenticated user's categories", async () => {
    persistence.users.push({
      id: "category-owner",
      role: "CLIENT",
      isActive: true,
      deletedAt: null,
    });
    const headers = {
      authorization: `Bearer ${generateAccessToken("category-owner", "CLIENT")}`,
    };

    const income = await post("/api/categories", {
      name: "Salary",
      type: "INCOME",
      remark: "Monthly salary",
      userId: "attacker-selected-user",
    }, headers);
    const expense = await post("/api/categories", {
      name: "Salary",
      type: "EXPENSE",
    }, headers);

    expect(income.status).toBe(201);
    expect(income.body.data?.["userId"]).toBe("category-owner");
    expect(expense.status).toBe(201);

    await persistence.categoryModel.create({
      userId: "another-user",
      name: "Private",
      type: "EXPENSE",
    });

    const page = await fetch(apiUrl("/api/categories?page=1&limit=1"), { headers });
    const pageBody = await page.json() as {
      data: {
        categories: Array<Record<string, unknown>>;
        pagination: Record<string, unknown>;
      };
    };
    expect(page.status).toBe(200);
    expect(pageBody.data.categories).toHaveLength(1);
    expect(pageBody.data.pagination).toMatchObject({
      page: 1,
      limit: 1,
      totalItems: 2,
      totalPages: 2,
      hasNextPage: true,
    });

    const categoryId = String(income.body.data?.["id"]);
    expect((await fetch(apiUrl(`/api/categories/${categoryId}`), { headers })).status).toBe(200);

    const updated = await fetch(apiUrl(`/api/categories/${categoryId}`), {
      method: "PATCH",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify({ name: "Paycheck", isActive: false }),
    });
    expect(updated.status).toBe(200);
    expect((await updated.json()).data).toMatchObject({
      name: "Paycheck",
      isActive: false,
    });

    expect((await fetch(apiUrl(`/api/categories/${categoryId}`), {
      method: "DELETE",
      headers,
    })).status).toBe(200);
    expect((await fetch(apiUrl(`/api/categories/${categoryId}`), { headers })).status).toBe(404);
    expect((await fetch(apiUrl("/api/categories/test-category-3"), { headers })).status).toBe(404);
  });

  it("requires authentication and rejects unsupported transaction types", async () => {
    expect((await fetch(apiUrl("/api/categories"))).status).toBe(401);

    persistence.users.push({
      id: "category-user",
      role: "CLIENT",
      isActive: true,
      deletedAt: null,
    });
    const headers = {
      authorization: `Bearer ${generateAccessToken("category-user", "CLIENT")}`,
    };

    const invalidCategory = await post("/api/categories", {
      name: "Other",
      type: "TRANSFER",
    }, headers);
    expect(invalidCategory.status).toBe(400);
  });

  it("prevents changing a category type while active transactions reference it", async () => {
    const userId = "category-type-owner";
    const categoryId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    persistence.users.push({
      id: userId,
      role: "CLIENT",
      isActive: true,
      deletedAt: null,
    });
    persistence.categories.push({
      id: categoryId,
      userId,
      name: "Food",
      type: "EXPENSE",
    });
    persistence.transactions.push({
      id: "category-type-transaction",
      userId,
      categoryId,
      deletedAt: null,
    });
    const headers = {
      authorization: `Bearer ${generateAccessToken(userId, "CLIENT")}`,
    };

    const conflict = await fetch(apiUrl(`/api/categories/${categoryId}`), {
      method: "PATCH",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify({ type: "INCOME" }),
    });
    expect(conflict.status).toBe(409);

    persistence.transactions[0]!["deletedAt"] = new Date();
    const updated = await fetch(apiUrl(`/api/categories/${categoryId}`), {
      method: "PATCH",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify({ type: "INCOME" }),
    });
    expect(updated.status).toBe(200);
    expect((await updated.json()).data.type).toBe("INCOME");
  });
});
