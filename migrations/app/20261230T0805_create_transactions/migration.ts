#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/358bf79d8b2b1ea36f1a047a4051055b095b919213e1a5bf3048edb53cf590d7/contract';
import endContract from '../../snapshots/358bf79d8b2b1ea36f1a047a4051055b095b919213e1a5bf3048edb53cf590d7/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/714a100206369f401c463ee45d4a80b89022cdc31f42897599af47d53f4e015b/contract';
import startContract from '../../snapshots/714a100206369f401c463ee45d4a80b89022cdc31f42897599af47d53f4e015b/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, fn, primaryKey, sql } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'transactions',
        columns: [
          col('account_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('amount', 'numeric(18,2)', {
            notNull: true,
            codecRef: {
              codecId: 'pg/numeric-bignumber@1',
              typeParams: { precision: 18, scale: 2 },
            },
          }),
          col('category_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('deleted_at', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'uuid', {
            notNull: true,
            default: fn(sql`gen_random_uuid()`),
            codecRef: { codecId: 'pg/uuid@1' },
          }),
          col('remark', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('savings_goal_id', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('title', 'character varying(150)', {
            codecRef: { codecId: 'sql/varchar@1', typeParams: { length: 150 } },
          }),
          col('transaction_date', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('updated_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('user_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createIndex({
        schema: 'public',
        table: 'transactions',
        index: 'transactions_account_id_idx_3b48271c',
        columns: ['account_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'transactions',
        index: 'transactions_category_id_idx_da7213d4',
        columns: ['category_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'transactions',
        index: 'transactions_savings_goal_id_idx_acb2a6f9',
        columns: ['savings_goal_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'transactions',
        index: 'transactions_user_id_idx_6c952402',
        columns: ['user_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'transactions',
        index: 'transactions_user_id_transaction_date_idx_bb244521',
        columns: ['user_id', 'transaction_date'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'transactions',
        foreignKey: {
          name: 'transactions_account_id_fkey',
          columns: ['account_id'],
          references: { schema: 'public', table: 'accounts', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'transactions',
        foreignKey: {
          name: 'transactions_category_id_fkey',
          columns: ['category_id'],
          references: { schema: 'public', table: 'categories', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'transactions',
        foreignKey: {
          name: 'transactions_user_id_fkey',
          columns: ['user_id'],
          references: { schema: 'public', table: 'users', columns: ['id'] },
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
