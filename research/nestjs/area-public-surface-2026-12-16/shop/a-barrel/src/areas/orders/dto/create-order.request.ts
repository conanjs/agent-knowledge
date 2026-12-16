import { IsInt, IsString, Matches, Max, Min } from 'class-validator';

/** Request DTO: the only fields a client may send to POST /orders. */
export class CreateOrderRequest {
  @IsString()
  @Matches(/^[a-z0-9-]{1,32}$/)
  sku: string;

  @IsInt()
  @Min(1)
  @Max(10_000)
  qty: number;
}
