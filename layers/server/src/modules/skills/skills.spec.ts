import { randomBytes } from 'node:crypto';
import {
  BadRequestException,
  type ExecutionContext,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import type { AuthenticatedUser } from '../../auth/auth.types.js';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../auth/guards/roles.guard.js';
import type { EnvConfig } from '../../config/env.validation.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import type { RedisService } from '../../redis/redis.service.js';
import { UpdateSkillNodeDetailDto, UpdateSkillProgressDto } from './dto/skills.dto.js';
import { SkillsController } from './skills.controller.js';
import { SkillsService } from './skills.service.js';
import type { CachedSkillNode } from './skills.types.js';

function createHttpContext(
  request: Record<string, unknown>,
  handler: (...args: unknown[]) => unknown,
  cls: new (...args: never[]) => unknown,
): ExecutionContext {
  return {
    getHandler: () => handler,
    getClass: () => cls,
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  } as unknown as ExecutionContext;
}

function makeUser(overrides: Partial<AuthenticatedUser> = {}): AuthenticatedUser {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    githubId: 'gh-user-1',
    username: 'learner1',
    role: Role.MEMBER,
    jti: 'jti-1',
    exp: 9999999999,
    ...overrides,
  };
}

function makeNode(overrides: Partial<CachedSkillNode> = {}): CachedSkillNode {
  return {
    id: '550e8400-e29b-41d4-a716-446655440001',
    slug: 'knowledge-backend-intro',
    pillar: 'Knowledge',
    category: 'Backend',
    title: 'Backend Intro',
    byColor: '#3B82F6',
    sourcePath: 'Knowledge/Backend/intro.md',
    parentId: null,
    sortOrder: 1,
    ...overrides,
  };
}

describe('SkillsController & SkillsService', () => {
  const jwtSecret = randomBytes(32).toString('hex');
  const jwtService = new JwtService();
  const reflector = new Reflector();
  const pipe = new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  });

  it('allows public/Guest access on getTree & getNodeDetail and restricts updateProgress to MEMBER+', async () => {
    const configService = { get: () => jwtSecret } as unknown as ConfigService<EnvConfig, true>;
    const redisService = {
      getClient: () => ({ get: vi.fn().mockResolvedValue(null) }),
    } as unknown as RedisService;
    const prismaService = { user: { upsert: vi.fn() } } as unknown as PrismaService;

    const jwtGuard = new JwtAuthGuard(
      reflector,
      jwtService,
      configService,
      redisService,
      prismaService,
    );
    const rolesGuard = new RolesGuard(reflector);

    for (const publicName of ['getTree', 'getNodeDetail']) {
      const handler = Object.getOwnPropertyDescriptor(SkillsController.prototype, publicName)
        ?.value as (...args: unknown[]) => unknown;
      const noTokenCtx = createHttpContext({ headers: {} }, handler, SkillsController);
      await expect(jwtGuard.canActivate(noTokenCtx)).resolves.toBe(true);
      expect(rolesGuard.canActivate(noTokenCtx)).toBe(true);
    }

    const progressHandler = Object.getOwnPropertyDescriptor(
      SkillsController.prototype,
      'updateProgress',
    )?.value as (...args: unknown[]) => unknown;

    const noTokenCtx = createHttpContext({ headers: {} }, progressHandler, SkillsController);
    await expect(jwtGuard.canActivate(noTokenCtx)).rejects.toThrow(UnauthorizedException);

    const guestCtx = createHttpContext(
      { user: makeUser({ role: Role.GUEST }) },
      progressHandler,
      SkillsController,
    );
    expect(() => rolesGuard.canActivate(guestCtx)).toThrow(ForbiddenException);

    const memberToken = jwtService.sign(
      {
        sub: '11111111-1111-4111-8111-111111111111',
        githubId: 'gh-1',
        username: 'member1',
        role: Role.MEMBER,
        jti: 'jti-member',
        type: 'access',
      },
      { secret: jwtSecret, expiresIn: '1h' },
    );
    const memberReq: Record<string, unknown> = {
      headers: { authorization: `Bearer ${memberToken}` },
    };
    const memberCtx = createHttpContext(memberReq, progressHandler, SkillsController);
    await expect(jwtGuard.canActivate(memberCtx)).resolves.toBe(true);
    expect(rolesGuard.canActivate(memberCtx)).toBe(true);
  });

  it('validates UpdateSkillProgressDto strictly (UUID nodeId + boolean completed)', async () => {
    await expect(
      pipe.transform(
        { nodeId: 'not-a-uuid', completed: true },
        { type: 'body', metatype: UpdateSkillProgressDto },
      ),
    ).rejects.toThrow(BadRequestException);

    await expect(
      pipe.transform(
        { nodeId: '550e8400-e29b-41d4-a716-446655440000', completed: 'yes' },
        { type: 'body', metatype: UpdateSkillProgressDto },
      ),
    ).rejects.toThrow(BadRequestException);

    await expect(
      pipe.transform(
        {
          nodeId: '550e8400-e29b-41d4-a716-446655440000',
          completed: true,
          userId: 'spoofed-user-id',
        },
        { type: 'body', metatype: UpdateSkillProgressDto },
      ),
    ).rejects.toThrow(BadRequestException);

    const valid = (await pipe.transform(
      { nodeId: '550e8400-e29b-41d4-a716-446655440000', completed: true },
      { type: 'body', metatype: UpdateSkillProgressDto },
    )) as UpdateSkillProgressDto;
    expect(valid.nodeId).toBe('550e8400-e29b-41d4-a716-446655440000');
    expect(valid.completed).toBe(true);
  });

  it('builds O(N) hierarchical skill tree with track grouping, progress merge, and Redis cache', async () => {
    const rootId = '550e8400-e29b-41d4-a716-446655440001';
    const childId = '550e8400-e29b-41d4-a716-446655440002';
    const grandChildId = '550e8400-e29b-41d4-a716-446655440003';
    const secondTrackId = '550e8400-e29b-41d4-a716-446655440004';

    const nodes: CachedSkillNode[] = [
      makeNode({ id: rootId, slug: 'root', title: 'Root Node', parentId: null }),
      makeNode({ id: childId, slug: 'child', title: 'Child Node', parentId: rootId }),
      makeNode({ id: grandChildId, slug: 'grand', title: 'Grandchild Node', parentId: childId }),
      makeNode({
        id: secondTrackId,
        slug: 'ts-basics',
        pillar: 'Programming_Language',
        category: 'TypeScript',
        title: 'TS Basics',
        parentId: null,
      }),
    ];

    const updatedAt = new Date('2026-12-07T10:00:00.000Z');
    const prisma = {
      skillNode: {
        findMany: vi.fn().mockResolvedValue(nodes),
      },
      userSkillProgress: {
        findMany: vi.fn().mockResolvedValue([
          { nodeId: childId, completed: true, updatedAt },
          { nodeId: secondTrackId, completed: true, updatedAt },
        ]),
      },
    } as unknown as PrismaService;

    const setJson = vi.fn().mockResolvedValue(undefined);
    const redis = {
      getJson: vi.fn().mockResolvedValue(null),
      setJson,
      del: vi.fn().mockResolvedValue(1),
    } as unknown as RedisService;

    const service = new SkillsService(prisma, redis);
    const result = await service.getSkillTree('user-1', {});

    expect(result.summary).toEqual({
      totalNodes: 4,
      completedNodes: 2,
      progressPercent: 50,
    });
    expect(result.tracks).toHaveLength(2);

    const knowledgeTrack = result.tracks.find((t) => t.track === 'Knowledge');
    expect(knowledgeTrack).toBeDefined();
    expect(knowledgeTrack?.totalNodes).toBe(3);
    expect(knowledgeTrack?.completedNodes).toBe(1);
    expect(knowledgeTrack?.progressPercent).toBe(33.33);
    expect(knowledgeTrack?.nodes).toHaveLength(1);
    expect(knowledgeTrack?.nodes[0]?.completed).toBe(false);
    expect(knowledgeTrack?.nodes[0]?.children[0]?.completed).toBe(true);
    expect(knowledgeTrack?.nodes[0]?.children[0]?.updatedAt).toBe(updatedAt.toISOString());
    expect(knowledgeTrack?.nodes[0]?.children[0]?.children[0]?.id).toBe(grandChildId);

    expect(setJson).toHaveBeenCalledWith('skills:tree:nodes:all', nodes, 300);
    expect(setJson).toHaveBeenCalledWith(
      'skills:progress:user:user-1',
      expect.any(Array),
      300,
    );
  });

  it('throws 404 NotFoundException when updating progress for a non-existent nodeId', async () => {
    const prisma = {
      skillNode: {
        findUnique: vi.fn().mockResolvedValue(null),
      },
    } as unknown as PrismaService;
    const redis = {
      del: vi.fn(),
    } as unknown as RedisService;

    const service = new SkillsService(prisma, redis);
    await expect(
      service.updateProgress('user-1', {
        nodeId: '550e8400-e29b-41d4-a716-446655440099',
        completed: true,
      }),
    ).rejects.toThrow(NotFoundException);
  });

  it('upserts user_skill_progress without prerequisite/quiz gates and invalidates Redis cache', async () => {
    const nodeId = '550e8400-e29b-41d4-a716-446655440002';
    const updatedAt = new Date('2026-12-07T11:00:00.000Z');
    const upsert = vi.fn().mockResolvedValue({ nodeId, completed: true, updatedAt });
    const prisma = {
      skillNode: {
        findUnique: vi.fn().mockResolvedValue({ id: nodeId }),
        count: vi.fn().mockResolvedValue(4),
      },
      userSkillProgress: {
        upsert,
        count: vi.fn().mockResolvedValue(1),
      },
    } as unknown as PrismaService;

    const del = vi.fn().mockResolvedValue(1);
    const redis = {
      del,
    } as unknown as RedisService;

    const service = new SkillsService(prisma, redis);
    const response = await service.updateProgress('user-1', {
      nodeId,
      completed: true,
    });

    expect(response).toEqual({
      nodeId,
      completed: true,
      updatedAt: updatedAt.toISOString(),
      summary: {
        totalNodes: 4,
        completedNodes: 1,
        progressPercent: 25,
      },
    });
    expect(upsert).toHaveBeenCalledWith({
      where: { userId_nodeId: { userId: 'user-1', nodeId } },
      create: { userId: 'user-1', nodeId, completed: true },
      update: { completed: true },
      select: { nodeId: true, completed: true, updatedAt: true },
    });
    expect(del).toHaveBeenCalledWith('skills:progress:user:user-1');
  });

  it('rejects root fields (title, category, pillar, slug, sortOrder) on UpdateSkillNodeDetailDto', async () => {
    await expect(
      pipe.transform(
        { title: 'Hack Title', category: 'Rust', pillar: 'Knowledge' },
        { type: 'body', metatype: UpdateSkillNodeDetailDto },
      ),
    ).rejects.toThrow(BadRequestException);

    const valid = (await pipe.transform(
      {
        summary: 'Hiểu biến',
        practiceNote: 'Thực hành ép kiểu',
        contentMd: '## Ví dụ\n```python\nx = 1\n```',
      },
      { type: 'body', metatype: UpdateSkillNodeDetailDto },
    )) as UpdateSkillNodeDetailDto;
    expect(valid).toMatchObject({
      summary: 'Hiểu biến',
      practiceNote: 'Thực hành ép kiểu',
    });
  });
});
