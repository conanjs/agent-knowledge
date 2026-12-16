// The provider's JSON shapes. They are named and spelled as the provider
// documents them, and nothing outside this folder imports them.
export interface ProviderChargeRequest {
  amount_minor: number;
  currency: 'EUR';
  capture: boolean;
}

export interface ProviderChargeResponse {
  charge_id: string;
  status: 'succeeded';
}

export interface ProviderErrorResponse {
  error: { type: 'card_declined' | 'rate_limited' | 'internal'; decline_code?: string; message: string };
}
