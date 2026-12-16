import express from 'express';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import type { z } from 'zod';

/** An error whose status and stable code are meant for the client. */
export class HttpProblem extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields: { field: string; problem: string }[] | undefined;
  constructor(status: number, code: string, fields?: { field: string; problem: string }[]) {
    super(code);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

/** JSON bodies only, at most `limit` bytes. Anything else is refused before a handler runs. */
export function jsonBody(limit: number): RequestHandler[] {
  return [
    (req, _res, next) => {
      if (req.method === 'POST' && !req.is('application/json')) return next(new HttpProblem(415, 'unsupported_media_type'));
      next();
    },
    express.json({ limit }),
  ];
}

/** Parses a request body with the request DTO's schema; every problem at once, as 422. */
export function parseBody<S extends z.ZodType>(schema: S, body: unknown): z.output<S> {
  const result = schema.safeParse(body);
  if (result.success) return result.data;
  throw new HttpProblem(
    422,
    'validation_failed',
    result.error.issues.map((i) => ({ field: i.path.join('.') || '(body)', problem: i.message })),
  );
}

const BODY_PARSER: Record<string, [number, string]> = {
  'entity.too.large': [413, 'body_too_large'],
  'entity.parse.failed': [400, 'malformed_json'],
  'request.size.invalid': [400, 'malformed_request'],
  'charset.unsupported': [415, 'unsupported_charset'],
  'encoding.unsupported': [415, 'unsupported_encoding'],
};

/**
 * The one error-handling middleware. `statusOf` comes from the composition root, the only
 * place that may know the error classes of every business area.
 */
export function problemHandler(
  statusOf: (err: unknown) => [number, string] | undefined,
  log: (err: unknown) => void,
): ErrorRequestHandler {
  return (err, _req, res, next) => {
    if (res.headersSent) return next(err); // the default handler closes the connection
    if (err instanceof HttpProblem) {
      return res.status(err.status).json({ error: err.code, ...(err.fields ? { fields: err.fields } : {}) });
    }
    const fromParser = typeof err?.type === 'string' ? BODY_PARSER[err.type] : undefined;
    const known = fromParser ?? statusOf(err);
    if (known) return res.status(known[0]).json({ error: known[1] });
    log(err);
    res.status(500).json({ error: 'internal_error' }); // never the error's own text
  };
}
