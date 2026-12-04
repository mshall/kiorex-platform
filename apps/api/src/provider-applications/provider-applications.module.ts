import { Module } from '@nestjs/common';
import { ProviderApplicationsController } from './provider-applications.controller';
import { ProviderApplicationsService } from './provider-applications.service';
import { ProviderKycKybService } from './provider-kyc-kyb.service';
import { ProvidersModule } from '../providers/providers-public';
import { PassportModule } from '../passport/passport-public';
import { ProviderApplicationsPartnerController } from './provider-applications-partner.controller';

@Module({ imports: [ProvidersModule, PassportModule], controllers: [ProviderApplicationsController, ProviderApplicationsPartnerController], providers: [ProviderApplicationsService, ProviderKycKybService], exports: [ProviderApplicationsService] })
export class ProviderApplicationsModule {}
