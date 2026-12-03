import { Injectable, Module } from '@nestjs/common';
@Injectable() class PriceCalculator {}
// ---- modules-and-dependency-injection.md, Mental model artifact after the fix ----
@Module({ providers: [PriceCalculator], exports: [PriceCalculator] })  // lends PriceCalculator out
class PricingModule {}

@Injectable()
class CheckoutService {
  constructor(private readonly calc: PriceCalculator) {}               // the type is the token
}

@Module({ imports: [PricingModule], providers: [CheckoutService] })    // borrows it
class CheckoutModule {}
