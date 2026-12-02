import { Injectable } from '@nestjs/common';

@Injectable()
export class AService { constructor(readonly b: BService) {} }

@Injectable()
export class BService { constructor(readonly a: AService) {} }
