import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { CreateExampleDto } from '../dto/create-example.dto.js';
import { UpdateExampleDto } from '../dto/update-example.dto.js';
import { ExampleEntity } from '../entities/example.entity.js';
import { ExampleService } from '../services/example.service.js';

@ApiTags('Examples')
@Controller('examples')
export class ExampleController {
  constructor(private readonly exampleService: ExampleService) {}

  @Get()
  @ApiOperation({ summary: 'List all example items' })
  @ApiResponse({
    status: 200,
    description: 'List of example items returned',
    type: [ExampleEntity],
  })
  findAll(): ExampleEntity[] {
    return this.exampleService.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get an example item by ID' })
  @ApiParam({ name: 'id', description: 'Example UUID' })
  @ApiResponse({ status: 200, description: 'Example item found', type: ExampleEntity })
  @ApiResponse({ status: 404, description: 'Example item not found' })
  findOne(@Param('id', ParseUUIDPipe) id: string): ExampleEntity {
    return this.exampleService.findOne(id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a new example item' })
  @ApiResponse({ status: 201, description: 'Example item created', type: ExampleEntity })
  @ApiResponse({ status: 400, description: 'Validation failed' })
  create(@Body() dto: CreateExampleDto): ExampleEntity {
    return this.exampleService.create(dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update an existing example item' })
  @ApiParam({ name: 'id', description: 'Example UUID' })
  @ApiResponse({ status: 200, description: 'Example item updated', type: ExampleEntity })
  @ApiResponse({ status: 404, description: 'Example item not found' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateExampleDto): ExampleEntity {
    return this.exampleService.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete an example item' })
  @ApiParam({ name: 'id', description: 'Example UUID' })
  @ApiResponse({ status: 200, description: 'Example item deleted' })
  @ApiResponse({ status: 404, description: 'Example item not found' })
  remove(@Param('id', ParseUUIDPipe) id: string): { deleted: true; id: string } {
    return this.exampleService.remove(id);
  }
}
