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

describe("auth HTTP routes", () => {
  useHttpTestSetup();

  it("serves the health route", async () => {
    const response = await fetch(apiUrl("/health"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toMatchObject({ success: true });
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("rejects request bodies larger than the configured limit", async () => {
    const response = await fetch(apiUrl("/api/auth/register"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ payload: "x".repeat(1024 * 1024) }),
    });
    const body = await response.json();

    expect(response.status).toBe(413);
    expect(body.error).toBe("Payload exceeds the 1mb limit");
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
    await post("/api/auth/register", {
      username: "alex",
      fullName: "Alex Example",
      phoneNumber: "095551234567",
      password: "pass1234",
    });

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
