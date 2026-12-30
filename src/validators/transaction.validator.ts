import BigNumber from "bignumber.js";
import { z } from "zod";
import { TRANSACTION_TYPES } from "../types/category.types.js";
import { paginationSchema } from "../utils/paginate.js";

const amountSchema = z.union([
  z.number().finite(),
  z.string().regex(
    /^-?\d{1,16}(\.\d{1,2})?$/,
    "amount must be a valid amount with at most 2 decimal places",
  ),
]).transform((amount) => new BigNumber(amount)).refine(
  (amount) => {
    const decimalPlaces = amount.decimalPlaces();
    return decimalPlaces !== null &&
      decimalPlaces <= 2 &&
      amount.abs().isLessThan("1e16");
  },
  "amount must be within the supported range and have at most 2 decimal places",
).refine(
  (amount) => amount.isGreaterThan(0),
  "amount must be greater than zero",
);

const transactionFields = {
  accountId: z.uuid(),
  categoryId: z.uuid(),
  savingsGoalId: z.uuid().nullable(),
  title: z.string().max(150).nullable(),
  amount: amountSchema,
  transactionDate: z.iso.datetime({ offset: true }).transform((date) => new Date(date)),
  remark: z.string().nullable(),
};

export const createTransactionSchema = z.object({
  accountId: transactionFields.accountId,
  categoryId: transactionFields.categoryId,
  savingsGoalId: transactionFields.savingsGoalId.optional(),
  title: transactionFields.title.optional(),
  amount: transactionFields.amount,
  transactionDate: transactionFields.transactionDate,
  remark: transactionFields.remark.optional(),
});

export const updateTransactionSchema = z.object({
  accountId: transactionFields.accountId.optional(),
  categoryId: transactionFields.categoryId.optional(),
  savingsGoalId: transactionFields.savingsGoalId.optional(),
  title: transactionFields.title.optional(),
  amount: transactionFields.amount.optional(),
  transactionDate: transactionFields.transactionDate.optional(),
  remark: transactionFields.remark.optional(),
}).refine((input) => Object.keys(input).length > 0, {
  message: "At least one transaction field must be provided",
});

const filterDateSchema = z.union([
  z.iso.date().transform((date) => ({
    value: new Date(`${date}T00:00:00.000Z`),
    dateOnly: true,
  })),
  z.iso.datetime({ offset: true }).transform((date) => ({
    value: new Date(date),
    dateOnly: false,
  })),
]);

export const listTransactionsSchema = paginationSchema.extend({
  startDate: filterDateSchema.optional(),
  endDate: filterDateSchema.optional(),
  title: z.string().trim().min(1).max(150).optional(),
  categoryId: z.uuid().optional(),
  type: z.enum(TRANSACTION_TYPES).optional(),
}).transform(({ startDate, endDate, ...filters }) => {
  const endDateExclusive = endDate?.dateOnly ?? false;
  const endDateValue = endDate ? new Date(endDate.value) : undefined;
  if (endDateValue && endDateExclusive) {
    endDateValue.setUTCDate(endDateValue.getUTCDate() + 1);
  }

  return {
    ...filters,
    startDate: startDate?.value,
    endDate: endDateValue,
    endDateExclusive,
  };
}).refine(
  ({ startDate, endDate, endDateExclusive }) =>
    !startDate ||
    !endDate ||
    (endDateExclusive
      ? startDate.getTime() < endDate.getTime()
      : startDate.getTime() <= endDate.getTime()),
  { message: "endDate must be on or after startDate", path: ["endDate"] },
);
