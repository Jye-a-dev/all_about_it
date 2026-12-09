import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import {
  REQUEST_ID_HEADER_CANONICAL,
  resolveRequestId,
} from '../observability/observability.config.js';

interface ErrorResponseBody {
  success: false;
  statusCode: number;
  message: string | string[];
  requestId: string;
  error?: string;
  path: string;
  timestamp: string;
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request & { id?: string }>();
    const requestId =
      typeof request.id === 'string' && request.id.length > 0
        ? request.id
        : resolveRequestId(request.headers);

    if (!response.headersSent && !response.getHeader(REQUEST_ID_HEADER_CANONICAL)) {
      response.setHeader(REQUEST_ID_HEADER_CANONICAL, requestId);
    }

    const status =
      exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;

    let message: string | string[] = 'Internal server error';
    let errorName: string | undefined;

    if (exception instanceof HttpException) {
      const exceptionResponse = exception.getResponse();
      if (typeof exceptionResponse === 'string') {
        message = exceptionResponse;
      } else if (typeof exceptionResponse === 'object' && exceptionResponse !== null) {
        const resObj = exceptionResponse as Record<string, unknown>;
        if (typeof resObj.message === 'string' || Array.isArray(resObj.message)) {
          message = resObj.message as string | string[];
        }
        if (typeof resObj.error === 'string') {
          errorName = resObj.error;
        }
      }
    } else if (exception instanceof Error) {
      this.logger.error(
        `Unhandled exception [${requestId}] on ${request.method} ${request.url}: ${exception.message}`,
        exception.stack,
      );
    } else {
      this.logger.error(
        `Unknown exception [${requestId}] on ${request.method} ${request.url}`,
        String(exception),
      );
    }

    const body: ErrorResponseBody = {
      success: false,
      statusCode: status,
      message,
      requestId,
      ...(errorName ? { error: errorName } : {}),
      path: request.url,
      timestamp: new Date().toISOString(),
    };

    response.status(status).json(body);
  }
}
