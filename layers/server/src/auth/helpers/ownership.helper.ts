import { ForbiddenException } from '@nestjs/common';
import { Role } from '@prisma/client';
import type { AuthenticatedUser } from '../auth.types.js';

export function assertOwnership(
  resourceOwnerId: string,
  currentUser: AuthenticatedUser,
  allowAdmin = false,
): void {
  if (allowAdmin && currentUser.role === Role.ADMIN) {
    return;
  }

  if (resourceOwnerId !== currentUser.id) {
    throw new ForbiddenException('You do not have permission to access this resource');
  }
}
