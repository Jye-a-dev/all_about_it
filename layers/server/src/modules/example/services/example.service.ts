import { randomUUID } from 'node:crypto';
import { Injectable, NotFoundException } from '@nestjs/common';
import type { CreateExampleDto } from '../dto/create-example.dto.js';
import type { UpdateExampleDto } from '../dto/update-example.dto.js';
import type { ExampleEntity } from '../entities/example.entity.js';

@Injectable()
export class ExampleService {
  private readonly items = new Map<string, ExampleEntity>();

  constructor() {
    const now = new Date().toISOString();
    const seedId = randomUUID();
    this.items.set(seedId, {
      id: seedId,
      name: 'Initial Example',
      description: 'Seeded example resource for immediate testing',
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
  }

  findAll(): ExampleEntity[] {
    return Array.from(this.items.values());
  }

  findOne(id: string): ExampleEntity {
    const item = this.items.get(id);
    if (!item) {
      throw new NotFoundException(`Example with id "${id}" not found`);
    }
    return item;
  }

  create(dto: CreateExampleDto): ExampleEntity {
    const now = new Date().toISOString();
    const entity: ExampleEntity = {
      id: randomUUID(),
      name: dto.name,
      ...(dto.description !== undefined ? { description: dto.description } : {}),
      isActive: dto.isActive ?? true,
      createdAt: now,
      updatedAt: now,
    };
    this.items.set(entity.id, entity);
    return entity;
  }

  update(id: string, dto: UpdateExampleDto): ExampleEntity {
    const existing = this.findOne(id);
    const updated: ExampleEntity = {
      ...existing,
      ...(dto.name !== undefined ? { name: dto.name } : {}),
      ...(dto.description !== undefined ? { description: dto.description } : {}),
      ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      updatedAt: new Date().toISOString(),
    };
    this.items.set(id, updated);
    return updated;
  }

  remove(id: string): { deleted: true; id: string } {
    this.findOne(id);
    this.items.delete(id);
    return { deleted: true, id };
  }
}
