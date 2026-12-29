#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/714a100206369f401c463ee45d4a80b89022cdc31f42897599af47d53f4e015b/contract';
import endContract from '../../snapshots/714a100206369f401c463ee45d4a80b89022cdc31f42897599af47d53f4e015b/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/8d90d6b3c32bec4f8e602377dd09e54084f59a7638744d150ad771cd79fe0bf0/contract';
import startContract from '../../snapshots/8d90d6b3c32bec4f8e602377dd09e54084f59a7638744d150ad771cd79fe0bf0/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  col,
  fn,
  lit,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createNativeEnumType({
        schema: 'public',
        typeName: 'transaction_type',
        members: ['INCOME', 'EXPENSE', 'SAVING'],
      }),
      this.createTable({
        schema: 'public',
        table: 'categories',
        columns: [
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'uuid', {
            notNull: true,
            default: fn(sql`gen_random_uuid()`),
            codecRef: { codecId: 'pg/uuid@1' },
          }),
          col('is_active', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('name', 'character varying(100)', {
            notNull: true,
            codecRef: { codecId: 'sql/varchar@1', typeParams: { length: 100 } },
          }),
          col('remark', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('type', '"transaction_type"', {
            notNull: true,
            codecRef: { codecId: 'pg/enum@1', typeParams: { typeName: 'transaction_type' } },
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
      this.addUnique({
        schema: 'public',
        table: 'categories',
        constraint: 'categories_user_id_name_type_key',
        columns: ['user_id', 'name', 'type'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'categories',
        index: 'categories_user_id_idx_6c952402',
        columns: ['user_id'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'categories',
        foreignKey: {
          name: 'categories_user_id_fkey',
          columns: ['user_id'],
          references: { schema: 'public', table: 'users', columns: ['id'] },
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
