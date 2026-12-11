import { Module } from '@nestjs/common';
import { ControlPlaneModule } from '../control-plane/control-plane-public';
import { ProviderRegistryModule } from '../provider-registry/provider-registry-public';
import { LifecycleService } from './lifecycle.service';
import { ClaimsService } from './claims.service';
import { CredentialsService } from './credentials.service';
import { IdentitySupport } from './identity-support.service';
import { RelationshipsController } from './relationships.controller';
import { RelationshipsService } from './relationships.service';

/** OutboxModule and PrismaModule are global. */
@Module({
  imports: [ControlPlaneModule, ProviderRegistryModule],
  controllers: [RelationshipsController],
  providers: [IdentitySupport, RelationshipsService, CredentialsService, ClaimsService, LifecycleService],
  exports: [IdentitySupport, CredentialsService],
})
export class RelationshipsModule {}
