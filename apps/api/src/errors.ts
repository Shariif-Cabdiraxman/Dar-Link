import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Response } from 'express';

export function failure(status: number, code: string, message: string, details?: Record<string, unknown>) {
  return new HttpException({ error: { code, message, ...(details ? { details } : {}) } }, status);
}

@Catch()
export class ErrorFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    let status = exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    const body = exception instanceof HttpException ? exception.getResponse() : null;
    const codes: Record<number, string> = { 400: 'VALIDATION_ERROR', 401: 'UNAUTHENTICATED', 403: 'FORBIDDEN', 404: 'NOT_FOUND', 409: 'CONFLICT', 429: 'RATE_LIMITED', 503: 'DATABASE_UNAVAILABLE' };
    let error: Record<string, unknown>;
    if (body && typeof body === 'object' && 'error' in body && typeof (body as { error: unknown }).error === 'object') {
      error = (body as { error: Record<string, unknown> }).error;
    } else if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === 'P2002') {
        status = 409;
        error = { code: 'CONFLICT', message: 'That value is already in use' };
      } else if (exception.code === 'P2025') {
        status = 404;
        error = { code: 'NOT_FOUND', message: 'Resource not found' };
      } else {
        status = 400;
        error = { code: 'DATABASE_ERROR', message: 'The request could not be saved' };
      }
    } else if (exception instanceof Prisma.PrismaClientValidationError) {
      status = 400;
      error = { code: 'VALIDATION_ERROR', message: 'Invalid request fields' };
    } else {
      if (status >= 500) console.error(exception);
      error = { code: codes[status] || 'INTERNAL_ERROR', message: status >= 500 ? 'Service unavailable' : 'Request failed' };
    }
    response.status(status).json({ error });
  }
}
