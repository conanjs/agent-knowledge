import { inspect } from 'node:util';

const REDACTED = '[REDACTED]';

/** A value that prints as [REDACTED] on every path the lab tried; reveal() is the one way to read it. */
export class Secret {
  readonly #value: string;
  constructor(value: string) {
    this.#value = value;
  }
  reveal(): string {
    return this.#value;
  }
  toString(): string {
    return REDACTED;
  }
  toJSON(): string {
    return REDACTED;
  }
  [inspect.custom](): string {
    return REDACTED;
  }
}
