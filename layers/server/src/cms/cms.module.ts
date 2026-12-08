import { Module, forwardRef } from '@nestjs/common';
import { QueueModule } from '../queue/queue.module.js';
import { CmsSyncService } from './cms-sync.service.js';
import { CmsValidatorService } from './cms-validator.service.js';
import { CmsController, SyncTriggerController } from './cms.controller.js';
import { DriveKnowledgeSyncService } from './drive-knowledge-sync.service.js';
import { GoogleWorkspaceConnector } from './google-workspace.connector.js';
import { KnowledgeEmbeddingService } from './knowledge-embedding.service.js';

@Module({
  imports: [forwardRef(() => QueueModule)],
  controllers: [CmsController, SyncTriggerController],
  providers: [
    GoogleWorkspaceConnector,
    CmsValidatorService,
    KnowledgeEmbeddingService,
    DriveKnowledgeSyncService,
    CmsSyncService,
  ],
  exports: [
    CmsSyncService,
    CmsValidatorService,
    GoogleWorkspaceConnector,
    KnowledgeEmbeddingService,
    DriveKnowledgeSyncService,
  ],
})
export class CmsModule {}
