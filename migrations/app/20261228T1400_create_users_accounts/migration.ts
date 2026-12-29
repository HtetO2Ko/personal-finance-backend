#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/87cd6f22852280c0847f0d049bee5dcb236e1bf9d2d26d21d1caa842fa431600/contract';
import endContract from '../../snapshots/87cd6f22852280c0847f0d049bee5dcb236e1bf9d2d26d21d1caa842fa431600/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/de0326a8209b6a1a2663b6c532079b8e86f21dae6728979fa9cb63826a867b5e/contract';
import startContract from '../../snapshots/de0326a8209b6a1a2663b6c532079b8e86f21dae6728979fa9cb63826a867b5e/contract.json' with { type: 'json' };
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
      ...this.renameTable({ schema: 'public', table: 'User', to: 'users' }),
      ...this.renameColumn({
        schema: 'public',
        table: 'users',
        column: 'createdAt',
        to: 'created_at',
      }),
      ...this.renameColumn({
        schema: 'public',
        table: 'users',
        column: 'updatedAt',
        to: 'updated_at',
      }),
      this.createNativeEnumType({
        schema: 'public',
        typeName: 'account_type',
        members: ['CASH', 'BANK', 'DIGITAL_WALLET', 'OTHER'],
      }),
      this.dropConstraint({ schema: 'public', table: 'users', constraint: 'User_email_key' }),
      this.dropTable({ schema: 'public', table: 'Post' }),
      this.dropColumn({ schema: 'public', table: 'users', column: 'name' }),
      this.dropColumn({ schema: 'public', table: 'users', column: 'email' }),
      this.createTable({
        schema: 'public',
        table: 'accounts',
        columns: [
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('currency', 'character(3)', {
            notNull: true,
            default: lit('MMK'),
            codecRef: { codecId: 'sql/char@1', typeParams: { length: 3 } },
          }),
          col('description', 'text', { codecRef: { codecId: 'pg/text@1' } }),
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
          col('opening_balance', 'numeric(18,2)', {
            notNull: true,
            default: lit('0.00'),
            codecRef: {
              codecId: 'pg/numeric-bignumber@1',
              typeParams: { precision: 18, scale: 2 },
            },
          }),
          col('type', '"account_type"', {
            notNull: true,
            codecRef: { codecId: 'pg/enum@1', typeParams: { typeName: 'account_type' } },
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
      this.addColumn({
        schema: 'public',
        table: 'users',
        column: col('base_currency', 'character(3)', {
          notNull: true,
          default: lit('MMK'),
          codecRef: { codecId: 'sql/char@1', typeParams: { length: 3 } },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'users',
        column: col('deleted_at', 'timestamptz(3)', {
          codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'users',
        column: col('is_active', 'bool', {
          notNull: true,
          default: lit(true),
          codecRef: { codecId: 'pg/bool@1' },
        }),
      }),
      this.alterColumnType({ schema: 'public', table: 'users', column: 'id', type: 'uuid' }),
      this.setDefault({
        schema: 'public',
        table: 'users',
        column: col('id', 'uuid', {
          default: fn(sql`gen_random_uuid()`),
          codecRef: { codecId: 'pg/uuid@1' },
        }),
      }),
      this.setDefault({
        schema: 'public',
        table: 'users',
        column: col('updated_at', 'timestamptz(3)', {
          default: fn(sql`now()`),
          codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
        }),
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'users',
        column: 'username',
        type: 'character varying(50)',
      }),
      this.setNotNull({ schema: 'public', table: 'users', column: 'username' }),
      this.addColumnWithTemporaryDefault({
        schema: 'public',
        table: 'users',
        column: 'full_name',
        type: 'character varying(150)',
        temporaryDefault: sql`''`,
      }),
      this.addColumnWithTemporaryDefault({
        schema: 'public',
        table: 'users',
        column: 'password',
        type: 'character varying(255)',
        temporaryDefault: sql`''`,
      }),
      this.addRequiredColumnToEmptyTable({
        schema: 'public',
        table: 'users',
        column: 'phone_number',
        type: 'character varying(30)',
      }),
      this.addUnique({
        schema: 'public',
        table: 'accounts',
        constraint: 'accounts_user_id_name_key',
        columns: ['user_id', 'name'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'users',
        constraint: 'users_phone_number_key',
        columns: ['phone_number'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'users',
        constraint: 'users_username_key',
        columns: ['username'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'accounts',
        index: 'accounts_user_id_idx_6c952402',
        columns: ['user_id'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'accounts',
        foreignKey: {
          name: 'accounts_user_id_fkey',
          columns: ['user_id'],
          references: { schema: 'public', table: 'users', columns: ['id'] },
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
