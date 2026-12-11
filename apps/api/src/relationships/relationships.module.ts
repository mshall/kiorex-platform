import { Module } from '@nestjs/common';
import { ControlPlaneModule } from '../control-plane/control-plane-public';
import { ProviderRegistryModule } from '../provider-registry/provider-registry-public';
import { OrganizationRegistryModule } from '../organization-registry/organization-registry-public';
import { ProductAuthorizeController } from './product-authorize.controller';
import { ProfessionalModule } from '../professional/professional-public';
import { IdentityLifecycleService } from './lifecycle.service';
import { ClaimsService } from './claims.service';
import { CredentialsService } from './credentials.service';
import { IdentitySupport } from './identity-support.service';
import { RelationshipsController } from './relationships.controller';
import { RelationshipsService } from './relationships.service';

/** OutboxModule and PrismaModule are global. */
@Module({
  imports: [ControlPlaneModule, ProviderRegistryModule, OrganizationRegistryModule, ProfessionalModule],
  controllers: [RelationshipsController, ProductAuthorizeController],
  providers: [IdentitySupport, RelationshipsService, CredentialsService, ClaimsService, IdentityLifecycleService],
  exports: [IdentitySupport, CredentialsService],
})
export class RelationshipsModule {}
