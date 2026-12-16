import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { TransactionHandle } from '../../../../kernel';
import { inTransaction } from '../../../../platform/database';
import type { UnitOfWork } from '../../application/ports';

/** Gateway adapter: a TypeORM transaction behind the use cases' UnitOfWork port. */
@Injectable()
export class TypeOrmUnitOfWork implements UnitOfWork {
  constructor(private readonly dataSource: DataSource) {}

  run<T>(work: (tx: TransactionHandle) => Promise<T>): Promise<T> {
    return inTransaction(this.dataSource, work);
  }
}
