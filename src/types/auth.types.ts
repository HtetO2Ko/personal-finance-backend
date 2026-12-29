import type { Request } from "express";

export type UserRole = "ROOT_ADMIN" | "ADMIN" | "CLIENT";
export type ElevatedUserRole = Exclude<UserRole, "CLIENT">;

export interface RegisterInput {
  username: string;
  fullName: string;
  phoneNumber: string;
  password: string;
}

export interface AdminRegisterInput extends RegisterInput {
  userrole: ElevatedUserRole;
}

export interface LoginInput {
  identifier: string;
  password: string;
}

export interface AuthenticatedUser {
  userId: string;
  role: UserRole;
}

export interface AuthenticatedRequest extends Request {
  auth?: AuthenticatedUser;
}
