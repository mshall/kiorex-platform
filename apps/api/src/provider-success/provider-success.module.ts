import { Module } from '@nestjs/common';
import { CommsModule } from '../comms/comms-public';
import { ProviderSuccessOpsController, ProviderSuccessVerticalController } from './provider-success.controller';
import { ProviderSuccessService } from './provider-success.service';

/** OB-36 provider success after activation (mandate section 28). */
@Module({ imports: [CommsModule], controllers: [ProviderSuccessOpsController, ProviderSuccessVerticalController], providers: [ProviderSuccessService], exports: [ProviderSuccessService] })
export class ProviderSuccessModule {}
