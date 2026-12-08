import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { type Prisma, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import type { QueryAdminUsersDto, UpdateUserRoleDto } from './dto/admin.dto.js';

const ADMIN_USER_SELECT = {
  id: true,
  githubId: true,
  username: true,
  email: true,
  avatarUrl: true,
  role: true,
  createdAt: true,
  updatedAt: true,
  _count: {
    select: {
      presets: true,
      skillProgress: true,
      aiLogs: true,
    },
  },
} satisfies Prisma.UserSelect;

export type AdminUserRecord = Prisma.UserGetPayload<{ select: typeof ADMIN_USER_SELECT }>;

export interface PaginatedAdminUsersResult {
  items: AdminUserRecord[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface AdminDashboardStats {
  totalUsers: number;
  usersByRole: Record<Role, number>;
  activeTechStacks: number;
  totalSkillNodes: number;
  totalPresets: number;
  totalKnowledgeChunks: number;
  activeRegistryVersionHash: string | null;
  lastSync: {
    id: string;
    source: string;
    status: string;
    recordsProcessed: number;
    durationMs: number | null;
    createdAt: Date;
  } | null;
}

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  async listUsers(query: QueryAdminUsersDto): Promise<PaginatedAdminUsersResult> {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(Math.max(1, query.limit ?? 20), 100);
    const skip = (page - 1) * limit;

    const where: Prisma.UserWhereInput = {};
    if (query.role) {
      where.role = query.role;
    }

    const searchTerm = query.search?.trim();
    if (searchTerm && searchTerm.length > 0) {
      where.OR = [
        { username: { contains: searchTerm, mode: 'insensitive' } },
        { email: { contains: searchTerm, mode: 'insensitive' } },
        { githubId: { contains: searchTerm, mode: 'insensitive' } },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: ADMIN_USER_SELECT,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async getUserById(id: string): Promise<AdminUserRecord> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: ADMIN_USER_SELECT,
    });

    if (!user) {
      throw new NotFoundException(`User "${id}" not found`);
    }

    return user;
  }

  async updateUserRole(
    targetUserId: string,
    dto: UpdateUserRoleDto,
    currentAdminId: string,
  ): Promise<AdminUserRecord> {
    const targetUser = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, role: true },
    });

    if (!targetUser) {
      throw new NotFoundException(`User "${targetUserId}" not found`);
    }

    if (targetUser.id === currentAdminId && dto.role !== Role.ADMIN) {
      throw new BadRequestException('Admins cannot demote their own role');
    }

    if (targetUser.role === Role.ADMIN && dto.role !== Role.ADMIN) {
      const adminCount = await this.prisma.user.count({
        where: { role: Role.ADMIN },
      });
      if (adminCount <= 1) {
        throw new BadRequestException('Cannot demote the last remaining ADMIN user');
      }
    }

    return this.prisma.user.update({
      where: { id: targetUserId },
      data: { role: dto.role },
      select: ADMIN_USER_SELECT,
    });
  }

  async getDashboardStats(): Promise<AdminDashboardStats> {
    const [
      roleGroups,
      activeTechStacks,
      totalSkillNodes,
      totalPresets,
      totalKnowledgeChunks,
      activeSnapshot,
      lastSync,
    ] = await Promise.all([
      this.prisma.user.groupBy({
        by: ['role'],
        _count: { _all: true },
      }),
      this.prisma.techStack.count({ where: { isActive: true } }),
      this.prisma.skillNode.count(),
      this.prisma.preset.count(),
      this.prisma.knowledgeChunk.count(),
      this.prisma.registrySnapshot.findFirst({
        where: { isActive: true },
        orderBy: { createdAt: 'desc' },
        select: { versionHash: true },
      }),
      this.prisma.syncLog.findFirst({
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          source: true,
          status: true,
          recordsProcessed: true,
          durationMs: true,
          createdAt: true,
        },
      }),
    ]);

    const usersByRole: Record<Role, number> = {
      [Role.GUEST]: 0,
      [Role.MEMBER]: 0,
      [Role.CONTRIBUTOR]: 0,
      [Role.ADMIN]: 0,
    };

    let totalUsers = 0;
    for (const group of roleGroups) {
      usersByRole[group.role] = group._count._all;
      totalUsers += group._count._all;
    }

    return {
      totalUsers,
      usersByRole,
      activeTechStacks,
      totalSkillNodes,
      totalPresets,
      totalKnowledgeChunks,
      activeRegistryVersionHash: activeSnapshot?.versionHash ?? null,
      lastSync: lastSync ?? null,
    };
  }
}
