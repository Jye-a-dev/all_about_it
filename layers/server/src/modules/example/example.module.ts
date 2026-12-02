import { Module } from '@nestjs/common';
import { ExampleController } from './controllers/example.controller.js';
import { ExampleService } from './services/example.service.js';

@Module({
  controllers: [ExampleController],
  providers: [ExampleService],
  exports: [ExampleService],
})
export class ExampleModule {}
