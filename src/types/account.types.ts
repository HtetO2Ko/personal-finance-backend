import type BigNumber from "bignumber.js";

export const ACCOUNT_TYPES = ["CASH", "BANK", "DIGITAL_WALLET", "OTHER"] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

export interface AccountCreateData {
  name: string;
  type: AccountType;
  currency?: string;
  openingBalance?: BigNumber;
  description?: string;
}

export type AccountUpdateData = Partial<AccountCreateData>;
