import { Inject, Injectable, forwardRef } from '@nestjs/common';
import { CService } from './c.service.js';

@Injectable()
export class DService {
  constructor(@Inject(forwardRef(() => CService)) readonly c: CService) {}
}
