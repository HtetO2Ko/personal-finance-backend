import type { Request, Response, NextFunction } from "express";
import { SqlQueryError } from "@prisma/orm-family-sql/errors";
import {
  registerAdminSchema,
  loginSchema,
  renewAccessTokenSchema,
  registerSchema,
} from "../validators/auth.validator.js";
import {
  login as loginUser,
  renewAccessToken as renewUserAccessToken,
  registerClient,
  registerAdmin as registerAdminUser,
  InvalidCredentialsError,
  InvalidRefreshTokenError,
  RootAdminBootstrapUnavailableError,
  RegistrationConflictError,
} from "../services/auth.service.js";
import { errorResponse, successResponse } from "../utils/api-response.js";

function conflictResponse(res: Response, field: "username" | "phoneNumber") {
  const message = field === "username" ? "Username already exists" : "Phone number already exists";
  return errorResponse(res, message, `${field} is already in use`, 409);
}

type RegistrationResult = Awaited<ReturnType<typeof registerClient>>;

async function completeRegistration<TInput>(
  res: Response,
  next: NextFunction,
  input: TInput,
  createUser: (input: TInput) => Promise<RegistrationResult>,
  successMessage: string,
) {
  try {
    const user = await createUser(input);
    return successResponse(res, successMessage, user, 201);
  } catch (error) {
    if (error instanceof RegistrationConflictError) {
      return conflictResponse(res, error.field);
    }

    if (error instanceof RootAdminBootstrapUnavailableError) {
      return errorResponse(
        res,
        "Bootstrap unavailable",
        "A ROOT_ADMIN already exists; use a ROOT_ADMIN access token",
        409,
      );
    }

    if (SqlQueryError.is(error) && error.sqlState === "23505") {
      if (error.constraint === "users_username_key") {
        return conflictResponse(res, "username");
      }

      if (error.constraint === "users_phone_number_key") {
        return conflictResponse(res, "phoneNumber");
      }
    }

    return next(error);
  }
}

function invalidBodyResponse(
  res: Response,
  issues: { message: string }[],
) {
  const details = issues.map((issue) => issue.message).join(", ");
  return errorResponse(res, "Invalid request body", details, 400);
}

export async function register(req: Request, res: Response, next: NextFunction) {
  const parsedBody = registerSchema.safeParse(req.body);

  if (!parsedBody.success) {
    return invalidBodyResponse(res, parsedBody.error.issues);
  }

  return completeRegistration(
    res,
    next,
    parsedBody.data,
    registerClient,
    "Client registered successfully",
  );
}

export async function registerAdmin(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const parsedBody = registerAdminSchema.safeParse(req.body);

  if (!parsedBody.success) {
    return invalidBodyResponse(res, parsedBody.error.issues);
  }

  return completeRegistration(
    res,
    next,
    parsedBody.data,
    (input) => registerAdminUser(input, { bootstrap: req.adminBootstrap === true }),
    "Admin user registered successfully",
  );
}

export async function login(req: Request, res: Response, next: NextFunction) {
  const parsedBody = loginSchema.safeParse(req.body);

  if (!parsedBody.success) {
    return invalidBodyResponse(res, parsedBody.error.issues);
  }

  try {
    const user = await loginUser(parsedBody.data);
    return successResponse(res, "Login successful", user);
  } catch (error) {
    if (error instanceof InvalidCredentialsError) {
      return errorResponse(res, "Unauthorized", "Invalid username/phone number or password", 401);
    }

    return next(error);
  }
}

export async function renewAccessToken(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const parsedBody = renewAccessTokenSchema.safeParse(req.body);

  if (!parsedBody.success) {
    return invalidBodyResponse(res, parsedBody.error.issues);
  }

  try {
    const tokens = await renewUserAccessToken(parsedBody.data.refreshToken);
    return successResponse(res, "Access token renewed successfully", tokens);
  } catch (error) {
    if (error instanceof InvalidRefreshTokenError) {
      return errorResponse(res, "Unauthorized", "Invalid or expired refresh token", 401);
    }

    return next(error);
  }
}
