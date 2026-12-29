import bcrypt from "bcryptjs";
import {
  authRepository,
  type AuthUserRepository,
} from "../repositories/auth.repository.js";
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
  repository: AuthUserRepository = authRepository,
) {
  const [existingUsername, existingPhoneNumber] = await Promise.all([
    repository.findByUsername(input.username),
    repository.findByPhoneNumber(input.phoneNumber),
  ]);

  if (existingUsername) {
    throw new RegistrationConflictError("username");
  }
  if (existingPhoneNumber) {
    throw new RegistrationConflictError("phoneNumber");
  }

  const password = await bcrypt.hash(input.password, 12);
  const user = await repository.create({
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

    return authRepository.withBootstrapTransaction(async (repository) => {
      const existingRootAdmin = await repository.findByRole("ROOT_ADMIN");

      if (existingRootAdmin) {
        throw new RootAdminBootstrapUnavailableError();
      }

      return registerUser(userInput, userrole, repository);
    });
  }

  return registerUser(userInput, userrole);
}

export async function login(input: LoginInput) {
  const usernameMatch = await authRepository.findByUsername(input.identifier);
  const user =
    usernameMatch ??
    (await authRepository.findByPhoneNumber(input.identifier));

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

  const user = await authRepository.findById(payload.sub);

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
