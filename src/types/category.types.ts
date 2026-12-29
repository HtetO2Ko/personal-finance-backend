export const TRANSACTION_TYPES = ["INCOME", "EXPENSE", "SAVING"] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];

export interface CategoryCreateData {
  name: string;
  type: TransactionType;
  remark?: string;
}

export interface CategoryUpdateData {
  name?: string;
  type?: TransactionType;
  remark?: string;
  isActive?: boolean;
}
