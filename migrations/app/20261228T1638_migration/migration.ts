#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/87cd6f22852280c0847f0d049bee5dcb236e1bf9d2d26d21d1caa842fa431600/contract';
import startContract from '../../snapshots/87cd6f22852280c0847f0d049bee5dcb236e1bf9d2d26d21d1caa842fa431600/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/8d90d6b3c32bec4f8e602377dd09e54084f59a7638744d150ad771cd79fe0bf0/contract';
import endContract from '../../snapshots/8d90d6b3c32bec4f8e602377dd09e54084f59a7638744d150ad771cd79fe0bf0/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, lit } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createNativeEnumType({
        schema: 'public',
        typeName: 'user_role',
        members: ['ROOT_ADMIN', 'ADMIN', 'CLIENT'],
      }),
      this.addColumn({
        schema: 'public',
        table: 'users',
        column: col('role', '"user_role"', {
          notNull: true,
          default: lit('CLIENT'),
          codecRef: { codecId: 'pg/enum@1', typeParams: { typeName: 'user_role' } },
        }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
