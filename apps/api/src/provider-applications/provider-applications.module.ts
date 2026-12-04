import { Module } from '@nestjs/common';
import { ProviderApplicationsController } from './provider-applications.controller';
import { ProviderApplicationsService } from './provider-applications.service';
import { ProviderKycKybService } from './provider-kyc-kyb.service';
import { ProvidersModule } from '../providers/providers-public';

@Module({ imports: [ProvidersModule], controllers: [ProviderApplicationsController], providers: [ProviderApplicationsService, ProviderKycKybService], exports: [ProviderApplicationsService] })
export class ProviderApplicationsModule {}
