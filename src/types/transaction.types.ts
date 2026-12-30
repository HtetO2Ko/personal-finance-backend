import type BigNumber from "bignumber.js";
import type { TransactionType } from "./category.types.js";

export interface TransactionCreateData {
  accountId: string;
  categoryId: string;
  savingsGoalId?: string | null;
  title?: string | null;
  amount: BigNumber;
  transactionDate: Date;
  remark?: string | null;
}

export type TransactionUpdateData = Partial<TransactionCreateData>;

export interface TransactionListFilters {
  page: number;
  limit: number;
  startDate?: Date;
  endDate?: Date;
  endDateExclusive: boolean;
  title?: string;
  categoryId?: string;
  type?: TransactionType;
}
