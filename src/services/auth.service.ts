import bcrypt from "bcryptjs";
import { db } from "../prisma/db.js";
import type {
  AdminRegisterInput,
  LoginInput,
  RegisterInput,
  UserRole,
} from "../types/auth.types.js";
import {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
} from "../utils/jwt.util.js";

export class RegistrationConflictError extends Error {
  constructor(readonly field: "username" | "phoneNumber") {
    super(`${field} is already in use`);
    this.name = "RegistrationConflictError";
  }
}

export class RootAdminBootstrapUnavailableError extends Error {
  constructor() {
    super("A root admin already exists; bootstrap is no longer available");
    this.name = "RootAdminBootstrapUnavailableError";
  }
}

export class InvalidCredentialsError extends Error {
  constructor() {
    super("Invalid credentials");
    this.name = "InvalidCredentialsError";
  }
}

export class InvalidRefreshTokenError extends Error {
  constructor() {
    super("Invalid or expired refresh token");
    this.name = "InvalidRefreshTokenError";
  }
}

async function registerUser(
  input: RegisterInput,
  role: UserRole,
  orm: typeof db.orm = db.orm,
) {
  const [existingUsername, existingPhoneNumber] = await Promise.all([
    orm.public.User.first({ username: input.username }),
    orm.public.User.first({ phoneNumber: input.phoneNumber }),
  ]);

  if (existingUsername) {
    throw new RegistrationConflictError("username");
  }
  if (existingPhoneNumber) {
    throw new RegistrationConflictError("phoneNumber");
  }

  const password = await bcrypt.hash(input.password, 12);
  const user = await orm.public.User.create({
    username: input.username,
    fullName: input.fullName,
    phoneNumber: input.phoneNumber,
    password,
    role,
  });

  return {
    id: user.id,
    username: user.username,
    role: user.role,
    fullName: user.fullName,
    phoneNumber: user.phoneNumber,
    baseCurrency: user.baseCurrency,
    isActive: user.isActive,
    createdAt: user.createdAt,
    accessToken: generateAccessToken(user.id, user.role),
    refreshToken: generateRefreshToken(user.id, user.role),
  };
}

export function registerClient(input: RegisterInput) {
  return registerUser(input, "CLIENT");
}

export function registerAdmin(
  input: AdminRegisterInput,
  options: { bootstrap?: boolean } = {},
) {
  const { userrole, ...userInput } = input;

  if (options.bootstrap) {
    if (userrole !== "ROOT_ADMIN") {
      throw new Error("Bootstrap can only create the first ROOT_ADMIN");
    }

    return db.transaction(async (tx) => {
      await tx.query(
        tx.raw.sql`SELECT pg_advisory_xact_lock(710029, 1) IS NOT NULL AS acquired`
          .returnsRow({ acquired: "pg/bool@1" })
          .build(),
      );

      const existingRootAdmin = await tx.orm.public.User.first({ role: "ROOT_ADMIN" });

      if (existingRootAdmin) {
        throw new RootAdminBootstrapUnavailableError();
      }

      return registerUser(userInput, userrole, tx.orm);
    });
  }

  return registerUser(userInput, userrole);
}

export async function login(input: LoginInput) {
  const usernameMatch = await db.orm.public.User.first({
    username: input.identifier,
  });
  const user =
    usernameMatch ??
    (await db.orm.public.User.first({ phoneNumber: input.identifier }));

  if (!user || !(await bcrypt.compare(input.password, user.password))) {
    throw new InvalidCredentialsError();
  }

  if (!user.isActive || user.deletedAt) {
    throw new InvalidCredentialsError();
  }

  return {
    id: user.id,
    username: user.username,
    role: user.role,
    fullName: user.fullName,
    phoneNumber: user.phoneNumber,
    baseCurrency: user.baseCurrency,
    isActive: user.isActive,
    createdAt: user.createdAt,
    accessToken: generateAccessToken(user.id, user.role),
    refreshToken: generateRefreshToken(user.id, user.role),
  };
}

export async function renewAccessToken(refreshToken: string) {
  let payload: ReturnType<typeof verifyRefreshToken>;

  try {
    payload = verifyRefreshToken(refreshToken);
  } catch {
    throw new InvalidRefreshTokenError();
  }

  if (typeof payload.sub !== "string" || !payload.sub) {
    throw new InvalidRefreshTokenError();
  }

  const user = await db.orm.public.User.first({ id: payload.sub });

  if (
    !user ||
    !user.isActive ||
    user.deletedAt ||
    user.role !== payload.role
  ) {
    throw new InvalidRefreshTokenError();
  }

  return {
    accessToken: generateAccessToken(user.id, user.role),
  };
}
