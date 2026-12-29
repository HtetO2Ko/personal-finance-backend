import { z } from "zod";

export const registerSchema = z.object({
  username: z.string().min(3).max(50),
  fullName: z.string().min(2).max(150),
  phoneNumber: z.string().min(5).max(30),
  password: z.string().min(4).max(128),
});

export const registerAdminSchema = registerSchema.extend({
  userrole: z.enum(["ADMIN", "ROOT_ADMIN"]),
});

export const loginSchema = z.object({
  identifier: z.string().min(1).optional(),
  idenifier: z.string().min(1).optional(),
  password: z.string().min(1),
}).refine(
  ({ identifier, idenifier }) => Boolean(identifier ?? idenifier),
  {
    path: ["identifier"],
    message: "identifier is required",
  },
).transform(({ identifier, idenifier, password }) => ({
  identifier: identifier ?? idenifier ?? "",
  password,
}));

export const renewAccessTokenSchema = z.object({
  refreshToken: z.string().min(1),
});
