import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { DriveExportService } from './drive-export.service.js';
import { ExportBlueprintService } from './export-blueprint.service.js';
import { ExportController } from './export.controller.js';
import { GithubExportService } from './github-export.service.js';

@Module({
  imports: [AuthModule],
  controllers: [ExportController],
  providers: [ExportBlueprintService, GithubExportService, DriveExportService],
  exports: [ExportBlueprintService, GithubExportService, DriveExportService],
})
export class ExportModule {}
