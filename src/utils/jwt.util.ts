import jwt, { type JwtPayload, type SignOptions } from "jsonwebtoken";
import { UserRole } from "../types/auth.types.js";

const JWT_SECRET: string = (() => {
  const secret = process.env.JWT_SECRET;

  if (!secret) {
    throw new Error("JWT_SECRET is not configured");
  }

  return secret;
})();

export function generateAccessToken(userId: string, role: UserRole): string {
  const options: SignOptions = {
    subject: userId,
    expiresIn: "24h",
  };

  return jwt.sign({ role, tokenType: "access" }, JWT_SECRET, options);
}

export function generateRefreshToken(userId: string, role: UserRole): string {
  const options: SignOptions = {
    subject: userId,
    expiresIn: "30d",
  };

  return jwt.sign({ role, tokenType: "refresh" }, JWT_SECRET, options);
}

function verifyToken(token: string, tokenType: "access" | "refresh"): JwtPayload {
  const decoded = jwt.verify(token, JWT_SECRET);

  if (typeof decoded === "string" || decoded.tokenType !== tokenType) {
    throw new Error(`Invalid ${tokenType} token`);
  }

  return decoded;
}

export function verifyAccessToken(token: string): JwtPayload {
  return verifyToken(token, "access");
}

export function verifyRefreshToken(token: string): JwtPayload {
  return verifyToken(token, "refresh");
}
