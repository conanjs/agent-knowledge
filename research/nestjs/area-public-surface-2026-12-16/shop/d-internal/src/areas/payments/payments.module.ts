import { Module } from '@nestjs/common';
import { PaymentsService } from './payments.service';
import { ProviderClient } from './internal/provider/provider.client';

@Module({
  providers: [PaymentsService, ProviderClient],
  exports: [PaymentsService],
})
export class PaymentsModule {}
