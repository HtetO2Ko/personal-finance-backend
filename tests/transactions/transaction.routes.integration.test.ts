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

describe("transaction HTTP routes", () => {
  useHttpTestSetup();

  it("creates, updates, and soft-deletes transactions for the authenticated user", async () => {
    const userId = "transaction-owner";
    const accountId = "11111111-1111-4111-8111-111111111111";
    const categoryId = "22222222-2222-4222-8222-222222222222";
    persistence.users.push({
      id: userId,
      role: "CLIENT",
      isActive: true,
      deletedAt: null,
    });
    persistence.accounts.push({
      id: accountId,
      userId,
      name: "Checking",
      type: "BANK",
      isActive: true,
      openingBalance: "100.00",
      currentBalance: "100.00",
    });
    persistence.categories.push({
      id: categoryId,
      userId,
      name: "Groceries",
      type: "EXPENSE",
      isActive: true,
    });
    const headers = {
      authorization: `Bearer ${generateAccessToken(userId, "CLIENT")}`,
    };

    const created = await post("/api/transactions", {
      accountId,
      categoryId,
      title: "Market",
      amount: "25.50",
      transactionDate: "2026-12-29T16:00:00.000Z",
      remark: "Weekly groceries",
      userId: "attacker-selected-user",
    }, headers);

    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({
      userId,
      accountId,
      categoryId,
      title: "Market",
      amount: "25.5",
    });
    expect(created.body.data).not.toHaveProperty("type");

    const transactionId = String(created.body.data?.["id"]);
    const listResponse = await fetch(apiUrl("/api/transactions"), { headers });
    expect(listResponse.status).toBe(200);
    expect((await listResponse.json()).data.transactions).toHaveLength(1);
    expect((await fetch(apiUrl(`/api/transactions/${transactionId}`), { headers })).status).toBe(404);
    const updated = await fetch(apiUrl(`/api/transactions/${transactionId}`), {
      method: "PATCH",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify({ title: "Updated market" }),
    });
    expect(updated.status).toBe(200);
    expect((await updated.json()).data.title).toBe("Updated market");

    const deleted = await fetch(apiUrl(`/api/transactions/${transactionId}`), {
      method: "DELETE",
      headers,
    });
    expect(deleted.status).toBe(200);
    expect((await deleted.json()).data.deletedAt).toBeTruthy();

    const deletedAgain = await fetch(apiUrl(`/api/transactions/${transactionId}`), {
      method: "DELETE",
      headers,
    });
    expect(deletedAgain.status).toBe(404);
  });

  it("keeps account balances in sync when transactions are created, changed, moved, and deleted", async () => {
    const userId = "transaction-balance-user";
    const firstAccountId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    const secondAccountId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
    const incomeCategoryId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
    const expenseCategoryId = "ffffffff-ffff-4fff-8fff-ffffffffffff";
    const savingsCategoryId = "99999999-9999-4999-8999-999999999999";
    persistence.users.push({
      id: userId,
      role: "CLIENT",
      isActive: true,
      deletedAt: null,
    });
    persistence.accounts.push(
      {
        id: firstAccountId,
        userId,
        openingBalance: "100.00",
        currentBalance: "100.00",
        isActive: true,
      },
      {
        id: secondAccountId,
        userId,
        openingBalance: "50.00",
        currentBalance: "50.00",
        isActive: true,
      },
    );
    persistence.categories.push(
      { id: incomeCategoryId, userId, name: "Income", type: "INCOME" },
      { id: expenseCategoryId, userId, name: "Expense", type: "EXPENSE" },
      { id: savingsCategoryId, userId, name: "Savings", type: "SAVING" },
    );
    const headers = {
      authorization: `Bearer ${generateAccessToken(userId, "CLIENT")}`,
    };
    const create = async (categoryId: string, amount: string, accountId = firstAccountId) => {
      const response = await post("/api/transactions", {
        accountId,
        categoryId,
        amount,
        transactionDate: "2026-12-29T16:00:00.000Z",
      }, headers);
      expect(response.status).toBe(201);
      return String(response.body.data?.["id"]);
    };
    const balance = (accountId: string) =>
      String(persistence.accounts.find((account) => account["id"] === accountId)?.["currentBalance"]);

    const incomeId = await create(incomeCategoryId, "30.00");
    const expenseId = await create(expenseCategoryId, "12.00");
    const savingsId = await create(savingsCategoryId, "5.00");
    expect(balance(firstAccountId)).toBe("113");

    const changedIncome = await fetch(apiUrl(`/api/transactions/${incomeId}`), {
      method: "PATCH",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify({ categoryId: expenseCategoryId, amount: "20.00" }),
    });
    expect(changedIncome.status).toBe(200);
    expect(balance(firstAccountId)).toBe("63");

    const movedIncome = await fetch(apiUrl(`/api/transactions/${incomeId}`), {
      method: "PATCH",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify({
        accountId: secondAccountId,
        categoryId: incomeCategoryId,
        amount: "25.00",
      }),
    });
    expect(movedIncome.status).toBe(200);
    expect(balance(firstAccountId)).toBe("83");
    expect(balance(secondAccountId)).toBe("75");

    const deletedMovedIncome = await fetch(apiUrl(`/api/transactions/${incomeId}`), {
      method: "DELETE",
      headers,
    });
    expect(deletedMovedIncome.status).toBe(200);
    expect(balance(secondAccountId)).toBe("50");

    expect((await fetch(apiUrl(`/api/transactions/${expenseId}`), {
      method: "DELETE",
      headers,
    })).status).toBe(200);
    expect((await fetch(apiUrl(`/api/transactions/${savingsId}`), {
      method: "DELETE",
      headers,
    })).status).toBe(200);
    expect(balance(firstAccountId)).toBe("100");
  });

  it("rejects expenses that exceed the available account balance", async () => {
    const userId = "transaction-insufficient-balance-user";
    const fundedAccountId = "aaaaaaaa-1111-4111-8111-111111111111";
    const emptyAccountId = "bbbbbbbb-2222-4222-8222-222222222222";
    const expenseCategoryId = "cccccccc-3333-4333-8333-333333333333";
    persistence.users.push({
      id: userId,
      role: "CLIENT",
      isActive: true,
      deletedAt: null,
    });
    persistence.accounts.push(
      {
        id: fundedAccountId,
        userId,
        openingBalance: "100.00",
        currentBalance: "100.00",
        isActive: true,
      },
      {
        id: emptyAccountId,
        userId,
        openingBalance: "0.00",
        currentBalance: "0.00",
        isActive: true,
      },
    );
    persistence.categories.push({
      id: expenseCategoryId,
      userId,
      name: "Food",
      type: "EXPENSE",
    });
    const headers = {
      authorization: `Bearer ${generateAccessToken(userId, "CLIENT")}`,
    };
    const createExpense = (accountId: string, amount: string) =>
      post("/api/transactions", {
        accountId,
        categoryId: expenseCategoryId,
        amount,
        transactionDate: "2026-12-29T16:00:00.000Z",
      }, headers);

    expect((await createExpense(fundedAccountId, "100.01")).status).toBe(409);
    expect((await createExpense(emptyAccountId, "0.01")).status).toBe(409);
    expect(String(persistence.accounts[0]?.["currentBalance"])).toBe("100.00");
    expect(String(persistence.accounts[1]?.["currentBalance"])).toBe("0.00");

    const created = await createExpense(fundedAccountId, "80.00");
    expect(created.status).toBe(201);
    expect(String(persistence.accounts[0]?.["currentBalance"])).toBe("20");

    const transactionId = String(created.body.data?.["id"]);
    const overdrawnUpdate = await fetch(apiUrl(`/api/transactions/${transactionId}`), {
      method: "PATCH",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify({ amount: "101.00" }),
    });
    expect(overdrawnUpdate.status).toBe(409);
    expect(String(persistence.accounts[0]?.["currentBalance"])).toBe("20");
    expect(String(persistence.transactions[0]?.["amount"])).toBe("80");
  });

  it("requires auth and rejects invalid ownership, saving categories, and amounts", async () => {
    expect((await fetch(apiUrl("/api/transactions"))).status).toBe(401);

    const userId = "transaction-user";
    const accountId = "33333333-3333-4333-8333-333333333333";
    const validAccountId = "55555555-5555-4555-8555-555555555555";
    const categoryId = "44444444-4444-4444-8444-444444444444";
    persistence.users.push({
      id: userId,
      role: "CLIENT",
      isActive: true,
      deletedAt: null,
    });
    persistence.accounts.push({
      id: accountId,
      userId: "another-user",
      name: "Private",
      type: "BANK",
      isActive: true,
    });
    persistence.accounts.push({
      id: validAccountId,
      userId,
      name: "Checking",
      type: "BANK",
      isActive: true,
    });
    persistence.categories.push({
      id: categoryId,
      userId,
      name: "Salary",
      type: "INCOME",
      isActive: true,
    });
    const headers = {
      authorization: `Bearer ${generateAccessToken(userId, "CLIENT")}`,
    };
    const input = {
      accountId,
      categoryId,
      amount: "12.00",
      transactionDate: "2026-12-29T16:00:00.000Z",
    };

    expect((await post("/api/transactions", input, headers)).status).toBe(400);
    expect((await post("/api/transactions", {
      ...input,
      accountId: validAccountId,
      savingsGoalId: "66666666-6666-4666-8666-666666666666",
    }, headers)).status).toBe(400);
    expect((await post("/api/transactions", {
      ...input,
      accountId: "not-a-uuid",
    }, headers)).status).toBe(400);
    expect((await post("/api/transactions", {
      ...input,
      amount: "12.345",
    }, headers)).status).toBe(400);
    expect((await post("/api/transactions", {
      ...input,
      accountId: validAccountId,
      savingsGoalId: "66666666-6666-4666-8666-666666666666",
    }, headers)).status).toBe(400);
    expect((await post("/api/transactions", {
      ...input,
      accountId: validAccountId,
      amount: "-12.00",
    }, headers)).status).toBe(400);
  });

  it("filters the authenticated user's transactions by date, title, category, and type", async () => {
    const userId = "transaction-filter-user";
    const categoryId = "77777777-7777-4777-8777-777777777777";
    const incomeCategoryId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const savingsCategoryId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    persistence.users.push({
      id: userId,
      role: "CLIENT",
      isActive: true,
      deletedAt: null,
    });
    persistence.categories.push(
      { id: categoryId, userId, name: "Expenses", type: "EXPENSE" },
      { id: incomeCategoryId, userId, name: "Income", type: "INCOME" },
      { id: savingsCategoryId, userId, name: "Savings", type: "SAVING" },
    );
    const transaction = (
      id: string,
      overrides: Record<string, unknown> = {},
    ) => ({
      id,
      userId,
      accountId: "88888888-8888-4888-8888-888888888888",
      categoryId,
      title: "Weekend Market",
      amount: "10.00",
      transactionDate: new Date("2026-12-31T23:59:59.999Z"),
      deletedAt: null,
      createdAt: new Date("2026-12-31T23:59:59.999Z"),
      updatedAt: new Date("2026-12-31T23:59:59.999Z"),
      ...overrides,
    });
    persistence.transactions.push(
      transaction("transaction-match-1"),
      transaction("transaction-match-2", {
        title: "Market supplies",
        transactionDate: new Date("2026-12-31T12:00:00.000Z"),
      }),
      transaction("transaction-wrong-title", { title: "Utilities" }),
      transaction("transaction-wrong-category", {
        categoryId: "99999999-9999-4999-8999-999999999999",
      }),
      transaction("transaction-wrong-type", { categoryId: incomeCategoryId }),
      transaction("transaction-saving", {
        categoryId: savingsCategoryId,
        title: "Monthly reserve",
      }),
      transaction("transaction-next-day", {
        transactionDate: new Date("2027-01-01T00:00:00.000Z"),
      }),
      transaction("transaction-deleted", { deletedAt: new Date() }),
      transaction("transaction-other-user", { userId: "another-user" }),
    );
    const headers = {
      authorization: `Bearer ${generateAccessToken(userId, "CLIENT")}`,
    };

    const response = await fetch(apiUrl(
      `/api/transactions?startDate=2026-12-31&endDate=2026-12-31&title=market&categoryId=${categoryId}&type=EXPENSE&page=1&limit=1`,
    ), { headers });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.transactions).toHaveLength(1);
    expect(body.data.pagination).toMatchObject({
      page: 1,
      limit: 1,
      totalItems: 2,
      totalPages: 2,
      hasNextPage: true,
    });

    const savingsResponse = await fetch(apiUrl("/api/transactions?type=SAVING"), { headers });
    const savingsBody = await savingsResponse.json();
    expect(savingsResponse.status).toBe(200);
    expect(savingsBody.data.transactions).toHaveLength(1);
    expect(savingsBody.data.transactions[0].categoryId).toBe(savingsCategoryId);

    const incomeResponse = await fetch(apiUrl("/api/transactions?type=INCOME"), { headers });
    const incomeBody = await incomeResponse.json();
    expect(incomeResponse.status).toBe(200);
    expect(incomeBody.data.transactions).toHaveLength(1);
    expect(incomeBody.data.transactions[0].categoryId).toBe(incomeCategoryId);
  });

  it("rejects invalid transaction filter parameters", async () => {
    const userId = "transaction-filter-validation";
    persistence.users.push({
      id: userId,
      role: "CLIENT",
      isActive: true,
      deletedAt: null,
    });
    const headers = {
      authorization: `Bearer ${generateAccessToken(userId, "CLIENT")}`,
    };

    expect((await fetch(apiUrl("/api/transactions?type=TRANSFER"), { headers })).status).toBe(400);
    expect((await fetch(apiUrl(
      "/api/transactions?startDate=2026-12-31&endDate=2026-12-30",
    ), { headers })).status).toBe(400);
    expect((await fetch(apiUrl("/api/transactions?categoryId=invalid"), { headers })).status).toBe(400);
  });
});
