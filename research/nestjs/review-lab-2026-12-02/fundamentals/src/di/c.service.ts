import { Inject, Injectable, forwardRef } from '@nestjs/common';
import { DService } from './d.service.js';

@Injectable()
export class CService {
  constructor(@Inject(forwardRef(() => DService)) readonly d: DService) {}
}
