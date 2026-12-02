import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ExampleEntity {
  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000' })
  id!: string;

  @ApiProperty({ example: 'Initial Example' })
  name!: string;

  @ApiPropertyOptional({ example: 'Seeded example resource for immediate testing' })
  description?: string;

  @ApiProperty({ example: true })
  isActive!: boolean;

  @ApiProperty({ example: '2026-11-27T00:00:00.000Z' })
  createdAt!: string;

  @ApiProperty({ example: '2026-11-27T00:00:00.000Z' })
  updatedAt!: string;
}
