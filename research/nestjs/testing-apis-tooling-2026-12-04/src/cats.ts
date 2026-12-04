import { Controller, Get, Injectable, Logger, Module } from '@nestjs/common';

@Injectable()
export class CatsService {
  private readonly logger = new Logger(CatsService.name);
  async findAll(): Promise<string[]> {
    this.logger.warn('retrying the cat store once');
    return ['Tom'];
  }
}

@Controller('cats')
export class CatsController {
  constructor(private readonly cats: CatsService) {}
  @Get() async findAll() { return { data: await this.cats.findAll() }; }
}

@Module({ controllers: [CatsController], providers: [CatsService] })
export class CatsModule {}
