import { Module } from '@nestjs/common';
import { OrderSummariesController } from './order-summaries.controller';
import { OrderSummariesQuery } from './order-summaries.query';

@Module({
  controllers: [OrderSummariesController],
  providers: [OrderSummariesQuery],
  exports: [OrderSummariesQuery],
})
export class OrderSummariesModule {}
