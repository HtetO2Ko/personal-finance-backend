import type { NextFunction, Request, Response } from "express";
import { timingSafeEqual } from "node:crypto";
import { authRepository } from "../repositories/auth.repository.js";
import { errorResponse } from "../utils/api-response.js";
import { verifyAccessToken } from "../utils/jwt.util.js";

function matchesBootstrapSecret(provided: string | undefined, configured: string | undefined) {
  if (!provided || !configured) {
    return false;
  }

  const providedBytes = Buffer.from(provided);
  const configuredBytes = Buffer.from(configured);

  return (
    providedBytes.length === configuredBytes.length &&
    timingSafeEqual(providedBytes, configuredBytes)
  );
}

export async function authorizeAdminRegistration(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const authorization = req.get("authorization");
  const token = authorization?.match(/^Bearer\s+(\S+)$/i)?.[1];

  if (!token) {
    if (req.body?.userrole !== "ROOT_ADMIN") {
      return errorResponse(res, "Unauthorized", "A ROOT_ADMIN access token is required", 401);
    }

    const bootstrapSecret = process.env.ADMIN_BOOTSTRAP_SECRET;

    if (!bootstrapSecret) {
      return errorResponse(res, "Service unavailable", "Admin bootstrap is not configured", 503);
    }

    if (Buffer.byteLength(bootstrapSecret, "utf8") < 32) {
      return errorResponse(
        res,
        "Service unavailable",
        "ADMIN_BOOTSTRAP_SECRET must be at least 32 bytes",
        503,
      );
    }

    if (!matchesBootstrapSecret(req.get("x-admin-bootstrap-secret"), bootstrapSecret)) {
      return errorResponse(res, "Unauthorized", "A valid bootstrap secret is required", 401);
    }

    req.adminBootstrap = true;
    return next();
  }

  let payload: ReturnType<typeof verifyAccessToken>;
  try {
    payload = verifyAccessToken(token);
  } catch {
    return errorResponse(res, "Unauthorized", "Invalid or expired access token", 401);
  }

  if (typeof payload.sub !== "string" || !payload.sub) {
    return errorResponse(res, "Unauthorized", "Invalid access token", 401);
  }

  const user = await authRepository.findById(payload.sub);

  if (!user || !user.isActive || user.deletedAt) {
    return errorResponse(res, "Unauthorized", "User is inactive or no longer exists", 401);
  }

  if (user.role !== "ROOT_ADMIN") {
    return errorResponse(res, "Forbidden", "ROOT_ADMIN role is required", 403);
  }

  req.auth = { userId: user.id, role: user.role };
  return next();
}
