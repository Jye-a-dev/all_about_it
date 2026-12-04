import { Module, forwardRef } from '@nestjs/common';
import { QueueModule } from '../queue/queue.module.js';
import { CmsSyncService } from './cms-sync.service.js';
import { CmsValidatorService } from './cms-validator.service.js';
import { CmsController } from './cms.controller.js';
import { GoogleWorkspaceConnector } from './google-workspace.connector.js';

@Module({
  imports: [forwardRef(() => QueueModule)],
  controllers: [CmsController],
  providers: [GoogleWorkspaceConnector, CmsValidatorService, CmsSyncService],
  exports: [CmsSyncService, CmsValidatorService, GoogleWorkspaceConnector],
})
export class CmsModule {}
