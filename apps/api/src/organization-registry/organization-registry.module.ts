import { Module } from '@nestjs/common';
import { ProviderRegistryModule } from '../provider-registry/provider-registry-public';
import { IdentityGovernanceService } from './identity-governance.service';
import { IdentityMigrationService } from './identity-migration.service';
import { IdentityQueuesService } from './identity-queues.service';
import { IdentityController } from './identity.controller';
import { IdentityResolverController } from './identity-resolver.controller';
import { OrganizationRegistryService } from './organization-registry.service';

@Module({
  imports: [ProviderRegistryModule],
  controllers: [IdentityController, IdentityResolverController],
  providers: [OrganizationRegistryService, IdentityGovernanceService, IdentityMigrationService, IdentityQueuesService],
  exports: [OrganizationRegistryService],
})
export class OrganizationRegistryModule {}
