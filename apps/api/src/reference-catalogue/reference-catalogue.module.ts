import { Module } from '@nestjs/common';
import { ReferenceCatalogueAdminController } from './reference-catalogue.controller';
import { ReferenceFeedController } from './reference-feed.controller';
import { ReferenceCatalogueService } from './reference-catalogue.service';
import { ReferenceImportService } from './reference-import.service';

@Module({ controllers: [ReferenceCatalogueAdminController, ReferenceFeedController], providers: [ReferenceCatalogueService, ReferenceImportService] })
export class ReferenceCatalogueModule {}
