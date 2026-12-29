import type { NextFunction, Request, Response } from "express";
import { authRepository } from "../repositories/auth.repository.js";
import { errorResponse } from "../utils/api-response.js";
import { verifyAccessToken } from "../utils/jwt.util.js";

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const authorization = req.get("authorization");
  const token = authorization?.match(/^Bearer\s+(\S+)$/i)?.[1];

  if (!token) {
    return errorResponse(res, "Unauthorized", "A valid access token is required", 401);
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

  try {
    const user = await authRepository.findById(payload.sub);

    if (!user || !user.isActive || user.deletedAt) {
      return errorResponse(res, "Unauthorized", "User is inactive or no longer exists", 401);
    }

    req.auth = { userId: user.id, role: user.role };
    return next();
  } catch (error) {
    return next(error);
  }
}
