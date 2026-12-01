import { Global, Module } from '@nestjs/common';
import { RecordsService } from './records.service';
import { RxVerifyLimiter } from './rx-verify-limiter';
import { STORAGE, storageAdapter } from './storage';
import { ProvidersModule } from '../providers/providers-public';
import { VaultController } from './vault.controller';

@Global()
@Module({ imports: [ProvidersModule], controllers: [VaultController], providers: [RecordsService, RxVerifyLimiter, { provide: STORAGE, useFactory: storageAdapter }], exports: [RecordsService] })
export class RecordsModule {}
