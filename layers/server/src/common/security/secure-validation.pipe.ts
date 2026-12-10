import { ValidationPipe, type ValidationPipeOptions } from '@nestjs/common';
import type { ValidationError } from 'class-validator';
import { EnvInjectionBlockedException, hasInjectionViolation } from './env-injection.validator.js';

export const DEFAULT_VALIDATION_OPTIONS: ValidationPipeOptions = {
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
};

/**
 * Global ValidationPipe that promotes `@NoEnvOrCommandInjection()` violations to
 * `400 ENV_INJECTION_BLOCKED`, without echoing the rejected value.
 */
export class SecureValidationPipe extends ValidationPipe {
  constructor(options: ValidationPipeOptions = DEFAULT_VALIDATION_OPTIONS) {
    super(options);
  }

  public override createExceptionFactory(): (validationErrors?: ValidationError[]) => unknown {
    const baseFactory = super.createExceptionFactory();
    return (validationErrors: ValidationError[] = []) => {
      if (hasInjectionViolation(validationErrors)) {
        return new EnvInjectionBlockedException('request body');
      }
      return baseFactory(validationErrors);
    };
  }
}
