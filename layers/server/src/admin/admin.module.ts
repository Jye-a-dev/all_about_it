import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller.js';
import { AdminService } from './admin.service.js';
import { TelemetryService } from './telemetry.service.js';

@Module({
  controllers: [AdminController],
  providers: [AdminService, TelemetryService],
  exports: [AdminService, TelemetryService],
})
export class AdminModule {}
