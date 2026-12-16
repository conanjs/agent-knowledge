/** What kind of refusal a business rule produced. The HTTP edge maps the kind to a status code. */
export type DomainErrorKind = 'invalid' | 'not_found' | 'conflict' | 'declined' | 'unavailable';

export class DomainError extends Error {
  constructor(
    readonly kind: DomainErrorKind,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'DomainError';
  }
}
