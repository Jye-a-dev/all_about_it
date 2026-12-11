import {
  type ArgumentsHost,
  BadRequestException,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
  PayloadTooLargeException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import {
  REQUEST_ID_HEADER_CANONICAL,
  resolveRequestId,
} from '../observability/observability.config.js';

/** The single JSON error envelope returned by every failing request. Never carries `stack`. */
export interface ErrorResponseBody {
  success: false;
  statusCode: number;
  error: string;
  message: string | string[];
  requestId: string;
  path: string;
  timestamp: string;
  errors?: unknown[];
  authUrl?: string;
}

const DEFAULT_RETRY_AFTER_SECONDS = 60;
const ERROR_CODE_PATTERN = /^[A-Z][A-Z0-9_]{2,63}$/;

const STATUS_ERROR_CODES: Readonly<Record<number, string>> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  405: 'METHOD_NOT_ALLOWED',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  415: 'UNSUPPORTED_MEDIA_TYPE',
  422: 'UNPROCESSABLE_ENTITY',
  429: 'TOO_MANY_REQUESTS',
  500: 'INTERNAL_SERVER_ERROR',
  502: 'BAD_GATEWAY',
  503: 'SERVICE_UNAVAILABLE',
  504: 'GATEWAY_TIMEOUT',
};

interface BodyParserErrorLike {
  type?: unknown;
  status?: unknown;
  statusCode?: unknown;
}

/**
 * Converts raw body-parser (http-errors) failures into HttpExceptions with safe,
 * payload-free messages. Returns the input untouched when it is not a parser error.
 */
export function mapBodyParserError(error: unknown): unknown {
  if (typeof error !== 'object' || error === null || error instanceof HttpException) {
    return error;
  }
  const { type, status, statusCode } = error as BodyParserErrorLike;
  const httpStatus = typeof status === 'number' ? status : statusCode;

  if (type === 'entity.too.large' || httpStatus === HttpStatus.PAYLOAD_TOO_LARGE) {
    return new PayloadTooLargeException({
      message: 'Request payload exceeds the 1MB limit',
      error: 'PAYLOAD_TOO_LARGE',
    });
  }
  if (type === 'entity.parse.failed') {
    return new BadRequestException({
      message: 'Malformed JSON request body',
      error: 'MALFORMED_JSON',
    });
  }
  if (typeof type === 'string' && typeof httpStatus === 'number' && httpStatus >= 400 && httpStatus < 500) {
    return new HttpException(
      { message: 'Request body could not be processed', error: STATUS_ERROR_CODES[httpStatus] ?? `HTTP_${httpStatus}` },
      httpStatus,
    );
  }
  return error;
}

function resolveErrorCode(status: number, candidate: unknown): string {
  if (typeof candidate === 'string' && ERROR_CODE_PATTERN.test(candidate)) {
    return candidate;
  }
  return STATUS_ERROR_CODES[status] ?? `HTTP_${status}`;
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(rawException: unknown, host: ArgumentsHost): void {
    const exception = mapBodyParserError(rawException);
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
    let codeCandidate: unknown;
    let details: unknown[] | undefined;
    let authUrl: string | undefined;

    if (exception instanceof HttpException) {
      const exceptionResponse = exception.getResponse();
      if (typeof exceptionResponse === 'string') {
        message = exceptionResponse;
      } else if (typeof exceptionResponse === 'object' && exceptionResponse !== null) {
        const resObj = exceptionResponse as Record<string, unknown>;
        if (typeof resObj.message === 'string' || Array.isArray(resObj.message)) {
          message = resObj.message as string | string[];
        }
        codeCandidate = resObj.code ?? resObj.error;
        if (Array.isArray(resObj.errors)) {
          details = resObj.errors;
        }
        if (typeof resObj.authUrl === 'string' && resObj.authUrl.startsWith('https://')) {
          authUrl = resObj.authUrl;
        }
      }
      if (status >= 500) {
        // Log only class + message; stack traces and payloads never reach logs or clients.
        this.logger.error(
          `HTTP ${status} [${requestId}] on ${request.method} ${request.path ?? request.url}: ${exception.name}`,
        );
      }
    } else {
      const name = exception instanceof Error ? exception.name : typeof exception;
      this.logger.error(
        `Unhandled exception [${requestId}] on ${request.method} ${request.path ?? request.url}: ${name}`,
      );
    }

    if (
      status === Number(HttpStatus.TOO_MANY_REQUESTS) &&
      !response.headersSent &&
      !response.getHeader('Retry-After')
    ) {
      response.setHeader('Retry-After', String(DEFAULT_RETRY_AFTER_SECONDS));
    }

    const body: ErrorResponseBody = {
      success: false,
      statusCode: status,
      error: resolveErrorCode(status, codeCandidate),
      message,
      requestId,
      path: request.path ?? request.url,
      timestamp: new Date().toISOString(),
      ...(details ? { errors: details } : {}),
      ...(authUrl ? { authUrl } : {}),
    };

    response.status(status).json(body);
  }
}

/** Alias kept for architecture docs that refer to the global filter by this name. */
export { HttpExceptionFilter as AllExceptionsFilter };
