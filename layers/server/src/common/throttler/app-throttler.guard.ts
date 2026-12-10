import { type ExecutionContext, Injectable } from '@nestjs/common';
import { ThrottlerException, ThrottlerGuard } from '@nestjs/throttler';
import type { ThrottlerLimitDetail } from '@nestjs/throttler/dist/throttler.guard.interface.js';

@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  protected override errorMessage = 'Too many requests, please try again later.';

  protected override getTracker(req: Record<string, unknown>): Promise<string> {
    const user = req.user as { id?: string } | undefined;
    if (user?.id) {
      return Promise.resolve(`user:${user.id}`);
    }

    const headers = req.headers as Record<string, string | string[] | undefined> | undefined;
    const realIpHeader = headers?.['x-real-ip'];
    const forwardedForHeader = headers?.['x-forwarded-for'];

    const realIp = Array.isArray(realIpHeader) ? realIpHeader[0] : realIpHeader;
    if (typeof realIp === 'string' && realIp.trim().length > 0) {
      return Promise.resolve(`ip:${realIp.trim()}`);
    }

    const forwardedFor = Array.isArray(forwardedForHeader)
      ? forwardedForHeader[0]
      : forwardedForHeader;
    if (typeof forwardedFor === 'string' && forwardedFor.trim().length > 0) {
      const firstIp = forwardedFor.split(',')[0]?.trim();
      if (firstIp) {
        return Promise.resolve(`ip:${firstIp}`);
      }
    }

    const reqIp = typeof req.ip === 'string' && req.ip.length > 0 ? req.ip : undefined;
    const socketIp = (req.socket as { remoteAddress?: string } | undefined)?.remoteAddress;
    return Promise.resolve(`ip:${reqIp ?? socketIp ?? 'unknown'}`);
  }

  protected override async throwThrottlingException(
    context: ExecutionContext,
    throttlerLimitDetail: ThrottlerLimitDetail,
  ): Promise<void> {
    const { res } = this.getRequestResponse(context);
    this.setResponseHeader(res, `${this.headerPrefix}-Limit`, throttlerLimitDetail.limit);
    this.setResponseHeader(res, `${this.headerPrefix}-Remaining`, 0);
    this.setResponseHeader(res, `${this.headerPrefix}-Reset`, throttlerLimitDetail.timeToExpire);
    this.setResponseHeader(res, 'Retry-After', throttlerLimitDetail.timeToBlockExpire);

    const message = await this.getErrorMessage(context, throttlerLimitDetail);
    throw new ThrottlerException(message);
  }
}
