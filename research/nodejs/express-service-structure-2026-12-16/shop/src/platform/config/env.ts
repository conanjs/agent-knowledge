import { z } from 'zod';
import { Secret } from './secret.ts';

/** The variables of one owner: a prefix and a Zod shape whose keys are the names after the prefix. */
export type Section<S extends z.ZodRawShape> = { prefix: string; shape: S };

export function section<S extends z.ZodRawShape>(prefix: string, shape: S): Section<S> {
  return { prefix, shape };
}

/** Helpers for the shapes. Environment values are strings, so numbers are coerced. */
export const env = {
  int: (o: { default?: number; min?: number; max?: number } = {}) => {
    let s = z.coerce.number().int();
    if (o.min !== undefined) s = s.min(o.min);
    if (o.max !== undefined) s = s.max(o.max);
    return o.default === undefined ? s : s.default(o.default);
  },
  url: () => z.url({ protocol: /^https?$/ }),
  secret: () => z.string().min(1).transform((v) => new Secret(v)),
};

export class ConfigError extends Error {
  readonly problems: string[];
  constructor(problems: string[]) {
    super(`invalid configuration:\n${problems.join('\n')}`);
    this.name = 'ConfigError';
    this.problems = problems;
  }
}

type Sections = Record<string, Section<z.ZodRawShape>>;
export type ConfigOf<T extends Sections> = { readonly [K in keyof T]: z.output<z.ZodObject<T[K]['shape']>> };

/**
 * Validates every section against a plain object of variables (never process.env itself)
 * and throws one ConfigError that lists every problem of every section.
 */
export function loadConfig<T extends Sections>(vars: Record<string, string | undefined>, sections: T): ConfigOf<T> {
  const problems: string[] = [];
  const out: Record<string, unknown> = {};
  for (const [key, { prefix, shape }] of Object.entries(sections)) {
    const input: Record<string, string> = {};
    for (const name of Object.keys(shape)) {
      const value = vars[prefix + name];
      if (value !== undefined && value !== '') input[name] = value; // empty counts as not set
    }
    const result = z.object(shape).safeParse(input);
    if (result.success) {
      out[key] = Object.freeze(result.data);
    } else {
      for (const issue of result.error.issues) {
        const name = prefix + issue.path.join('.');
        const missing = issue.code === 'invalid_type' && !(String(issue.path[0]) in input);
        problems.push(missing ? `${name}: required, but not set` : `${name}: ${issue.message}`);
      }
    }
  }
  if (problems.length > 0) throw new ConfigError(problems);
  return Object.freeze(out) as ConfigOf<T>;
}
