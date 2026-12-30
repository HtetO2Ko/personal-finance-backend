#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/358bf79d8b2b1ea36f1a047a4051055b095b919213e1a5bf3048edb53cf590d7/contract';
import startContract from '../../snapshots/358bf79d8b2b1ea36f1a047a4051055b095b919213e1a5bf3048edb53cf590d7/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/a3388140249563cbcf4abbdca46469ac5a6ce4d4c4b8c853ae0289cee663fa83/contract';
import endContract from '../../snapshots/a3388140249563cbcf4abbdca46469ac5a6ce4d4c4b8c853ae0289cee663fa83/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';
import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';

const { sql: db } = postgres({ contract: contractFromJson<End>(endContract) });

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'accounts',
        column: col('current_balance', 'numeric(18,2)', {
          codecRef: { codecId: 'pg/numeric-bignumber@1', typeParams: { precision: 18, scale: 2 } },
        }),
      }),
      this.dataTransform(this.endContract, 'backfill-accounts-current_balance', {
        backfillsColumn: { schema: 'public', table: 'accounts', column: 'current_balance' },
        check: () => db.public.accounts
          .select('id')
          .where((fields, fns) => fns.eq(fields.current_balance, null))
          .limit(1),
        run: () => db.public.accounts
          .update((fields) => ({ current_balance: fields.opening_balance }))
          .where((fields, fns) => fns.eq(fields.current_balance, null)),
      }),
      this.setNotNull({ schema: 'public', table: 'accounts', column: 'current_balance' }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
