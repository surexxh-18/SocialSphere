import { NextFunction, Request, Response } from 'express';
import { formatErrorResponse } from '../utils/errors';

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  const { statusCode, body } = formatErrorResponse(err);
  if (statusCode >= 500) {
    console.error('[ErrorHandler]', err);
  }
  res.status(statusCode).json(body);
}

