import type { Provider, Type } from '@nestjs/common';
import type { z } from 'zod';

/** The variables a loader reads: a plain object, never process.env itself. */
export type Vars = Readonly<Record<string, string | undefined>>;

/**
 * One owner's part of the configuration: the class that is both its type and
 * its injection token, the schema of the variables it reads (all with the
 * owner's prefix) and the mapping from validated variables to the section.
 */
export interface Section<T extends object = object> {
  readonly token: Type<T>;
  readonly schema: z.ZodType;
  readonly build: (env: never) => T;
}

export function defineSection<S extends z.ZodType, T extends object>(
  token: Type<T>,
  schema: S,
  build: (env: z.output<S>) => T,
): Section<T> {
  return { token, schema, build: build as (env: never) => T };
}

export class ConfigError extends Error {
  constructor(readonly problems: readonly string[]) {
    super(
      `invalid configuration (${problems.length} problem${problems.length === 1 ? '' : 's'}):\n` +
        problems.map((p) => `  - ${p}`).join('\n'),
    );
    this.name = 'ConfigError';
  }
}

/** The sections one program loaded: as providers for Nest, and by token for code that runs without Nest. */
export class Settings {
  constructor(private readonly values: ReadonlyMap<Type<object>, object>) {}

  get<T extends object>(token: Type<T>): T {
    const value = this.values.get(token);
    if (!value) throw new Error(`section ${token.name} was not loaded by this program`);
    return value as T;
  }

  get providers(): Provider[] {
    return [...this.values].map(([provide, useValue]) => ({ provide, useValue }));
  }
}

/** Validates every section against the same variables and reports every problem in one error. */
export function loadSettings(vars: Vars, sections: readonly Section[]): Settings {
  const problems: string[] = [];
  const values = new Map<Type<object>, object>();
  for (const section of sections) {
    const parsed = section.schema.safeParse(vars);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) problems.push(`${issue.path.join('.')}: ${issue.message}`);
      continue;
    }
    values.set(section.token, Object.freeze(section.build(parsed.data as never)));
  }
  if (problems.length > 0) throw new ConfigError(problems);
  return new Settings(values);
}
