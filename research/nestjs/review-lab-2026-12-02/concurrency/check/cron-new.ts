import 'reflect-metadata';
import { Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';

@Injectable()
export class Job {
  @Cron('* * * * * *', { waitForCompletion: true })
  async run() {}
}
