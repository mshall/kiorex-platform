import { Global, Module } from '@nestjs/common';
import { SeoSettingsAdminController, SeoSettingsPublicController } from './seo-settings.controller';
import { SeoSettingsService } from './seo-settings.service';

/** Global so the public-site renderer (and any later consumer) injects SeoSettingsService through the -public façade without a module import cycle. */
@Global()
@Module({ controllers: [SeoSettingsPublicController, SeoSettingsAdminController], providers: [SeoSettingsService], exports: [SeoSettingsService] })
export class SeoSettingsModule {}
