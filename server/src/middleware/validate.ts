import type { NextFunction, Request, Response } from 'express';
import type { ZodTypeAny, z } from 'zod';

/**
 * Validate `req.body` against a Zod schema and replace it with the parsed
 * (typed, trimmed, defaulted) value. Satisfies the "Input Validation"
 * security requirement.
 */
export function validateBody<S extends ZodTypeAny>(schema: S) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) return next(result.error);
    req.body = result.data as z.infer<S>;
    next();
  };
}

/** Same idea for query-string parameters (search / filter / sort / paging). */
export function validateQuery<S extends ZodTypeAny>(schema: S) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.query);
    if (!result.success) return next(result.error);
    // req.query is a getter in Express 5+, so we stash the parsed value instead.
    (req as Request & { validatedQuery?: unknown }).validatedQuery = result.data;
    next();
  };
}

/** Read the value produced by `validateQuery`. */
export function parsedQuery<T>(req: Request): T {
  return (req as Request & { validatedQuery?: T }).validatedQuery as T;
}
