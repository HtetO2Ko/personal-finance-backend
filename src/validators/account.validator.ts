import { z } from "zod";
import BigNumber from "bignumber.js";
import { ACCOUNT_TYPES } from "../types/account.types.js";

const openingBalanceSchema = z.union([
  z.number().finite(),
  z.string()
    .regex(/^-?\d{1,16}(\.\d{1,2})?$/, "openingBalance must be a valid amount with at most 2 decimal places"),
]).transform((balance) => new BigNumber(balance)).refine(
  (balance) => {
    const decimalPlaces = balance.decimalPlaces();
    return decimalPlaces !== null &&
      decimalPlaces <= 2 &&
      balance.abs().isLessThan("1e16");
  },
  "openingBalance must be within the supported range and have at most 2 decimal places",
);

const accountFields = {
  name: z.string().trim().min(1).max(100),
  type: z.enum(ACCOUNT_TYPES),
  currency: z.string().regex(/^[A-Za-z]{3}$/).transform((currency) => currency.toUpperCase()),
  openingBalance: openingBalanceSchema,
  description: z.string().optional(),
};

export const createAccountSchema = z.object({
  name: accountFields.name,
  type: accountFields.type,
  currency: accountFields.currency.optional(),
  openingBalance: accountFields.openingBalance.optional(),
  description: accountFields.description,
});

export const updateAccountSchema = z.object({
  name: accountFields.name.optional(),
  type: accountFields.type.optional(),
  currency: accountFields.currency.optional(),
  openingBalance: accountFields.openingBalance.optional(),
  description: accountFields.description,
}).refine((input) => Object.keys(input).length > 0, {
  message: "At least one account field must be provided",
});
