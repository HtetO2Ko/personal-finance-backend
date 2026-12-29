import { describe, expect, it } from "vitest";
import {
  loginSchema,
  registerAdminSchema,
  registerSchema,
  renewAccessTokenSchema,
} from "../../src/validators/auth.validator.js";

describe("auth request schemas", () => {
  it("accepts valid client registration and rejects a short password", () => {
    const body = {
      username: "alex",
      fullName: "Alex Example",
      phoneNumber: "095551234567",
      password: "pass1234",
    };

    expect(registerSchema.safeParse(body).success).toBe(true);
    expect(registerSchema.safeParse({ ...body, password: "123" }).success).toBe(false);
  });

  it("accepts only elevated roles for admin registration", () => {
    const body = {
      username: "alex",
      fullName: "Alex Example",
      phoneNumber: "095551234567",
      password: "pass1234",
    };

    expect(registerAdminSchema.safeParse({ ...body, userrole: "ADMIN" }).success).toBe(true);
    expect(registerAdminSchema.safeParse({ ...body, userrole: "ROOT_ADMIN" }).success).toBe(true);
    expect(registerAdminSchema.safeParse({ ...body, userrole: "CLIENT" }).success).toBe(false);
  });

  it("normalizes either spelling of the login identifier", () => {
    expect(
      loginSchema.safeParse({ identifier: "alex", password: "pass1234" }),
    ).toMatchObject({ success: true, data: { identifier: "alex" } });
    expect(
      loginSchema.safeParse({ idenifier: "095551234567", password: "pass1234" }),
    ).toMatchObject({ success: true, data: { identifier: "095551234567" } });
    expect(loginSchema.safeParse({ password: "pass1234" }).success).toBe(false);
  });

  it("requires a refresh token for access-token renewal", () => {
    expect(renewAccessTokenSchema.safeParse({ refreshToken: "token" }).success).toBe(true);
    expect(renewAccessTokenSchema.safeParse({}).success).toBe(false);
  });
});
