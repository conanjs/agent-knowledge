import { Module } from '@nestjs/common';
import { RedisStreamConsumer, RedisStreamPublisher } from './redis.streams';

@Module({
  providers: [RedisStreamPublisher, RedisStreamConsumer],
  exports: [RedisStreamPublisher, RedisStreamConsumer],
})
export class RedisModule {}
