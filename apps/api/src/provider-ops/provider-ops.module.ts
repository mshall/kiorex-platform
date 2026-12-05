import { Module } from '@nestjs/common';
import { ProviderApplicationsModule } from '../provider-applications/provider-applications-public';
import { ProviderOpsController } from './provider-ops.controller';
import { ProviderOpsHooks } from './provider-ops.hooks';
import { ProviderOpsService } from './provider-ops.service';

@Module({ imports: [ProviderApplicationsModule], controllers: [ProviderOpsController], providers: [ProviderOpsService, ProviderOpsHooks], exports: [ProviderOpsService, ProviderOpsHooks] })
export class ProviderOpsModule {}
