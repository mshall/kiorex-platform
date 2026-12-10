import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { CurrentUser, Roles, StepUp, type AuthUser } from '../common/auth';
import { badRequest } from '../common/errors';
import { ProviderRegistryService } from '../provider-registry/provider-registry-public';
import { assertDomain, IDENTITY_ROLES } from './identity-access';
import { IdentityGovernanceService } from './identity-governance.service';
import { IdentityMigrationService } from './identity-migration.service';
import * as D from './identity.dto';
import { ENTITY_TYPES, type EntityType } from './identity.types';
import { OrganizationRegistryService } from './organization-registry.service';

const entityType = (v: string): EntityType => {
  if (!(ENTITY_TYPES as readonly string[]).includes(v)) throw badRequest('UNKNOWN_ENTITY_TYPE', 'Unknown identity type');
  return v as EntityType;
};

/** Identity Governance Center API. Every route needs a steward role, and each service call checks the domain of the record it touches. */
@Controller('identity')
@Roles(...IDENTITY_ROLES)
export class IdentityController {
  constructor(
    private readonly registry: OrganizationRegistryService,
    private readonly governance: IdentityGovernanceService,
    private readonly migration: IdentityMigrationService,
    private readonly providers: ProviderRegistryService,
  ) {}

  @Post('practitioners') practitioner(@CurrentUser() u: AuthUser, @Body() b: D.CreatePractitionerDto) { assertDomain(u, 'PRACTITIONER'); return this.providers.registerPractitioner(u, b); }
  @Post('facilities') facility(@CurrentUser() u: AuthUser, @Body() b: D.CreateFacilityDto) { assertDomain(u, 'FACILITY'); return this.providers.registerFacility(u, b); }
  @Post('organizations') organization(@CurrentUser() u: AuthUser, @Body() b: D.CreateOrganizationDto) { return this.registry.createOrganization(u, b); }
  @Post('branches') branch(@CurrentUser() u: AuthUser, @Body() b: D.CreateBranchDto) { return this.registry.createBranch(u, b); }
  @Post('workforce') workforce(@CurrentUser() u: AuthUser, @Body() b: D.CreateWorkforceDto) { return this.registry.createWorkforce(u, b); }
  @Post('facilities/:id/operator') operator(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() b: D.OperatorDto) { return this.registry.setFacilityOperator(u, id, b.organizationId); }

  @Get('records/:type/:id') detail(@CurrentUser() u: AuthUser, @Param('type') t: string, @Param('id') id: string) { return this.registry.detail(u, entityType(t), id); }
  @Post('records/:type/:id/status') @StepUp() status(@CurrentUser() u: AuthUser, @Param('type') t: string, @Param('id') id: string, @Body() b: D.StatusDto) { return this.registry.setStatus(u, entityType(t), id, b.status, b.reason); }

  @Post('resolve') resolve(@CurrentUser() u: AuthUser, @Body() b: D.ResolveDto) { return this.registry.resolveByIdentifier(u, b.entityType, b.market, b.authority, b.value); }
  @Post('registrations') addRegistration(@CurrentUser() u: AuthUser, @Body() b: D.RegistrationDto) { return this.registry.addRegistration(u, b); }
  @Post('registrations/:id/revoke') @StepUp() revokeRegistration(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() b: D.RevokeDto) { return this.registry.revokeRegistration(u, id, b.reason); }
  @Post('mappings') map(@CurrentUser() u: AuthUser, @Body() b: D.MappingDto) { return this.registry.mapLocal(u, b); }
  @Post('mappings/:id/status') @StepUp() mappingStatus(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() b: D.MappingStatusDto) { return this.registry.setMappingStatus(u, id, b.status, b.reason); }

  @Get('governance/queues') queues(@CurrentUser() u: AuthUser) { return this.governance.queues(u); }
  @Post('governance/duplicates/scan') scan(@CurrentUser() u: AuthUser, @Body() b: D.ScanDto) { return this.governance.scan(u, b.entityType); }
  @Get('governance/duplicates') duplicates(@CurrentUser() u: AuthUser, @Query('entityType') t: string, @Query('status') status?: string) { return this.governance.candidates(u, entityType(String(t)), status ? String(status) : 'OPEN'); }
  @Post('governance/duplicates/:id/dismiss') dismiss(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() b: D.DismissDto) { return this.governance.dismiss(u, id, b.note); }

  @Post('governance/proposals/merge') merge(@CurrentUser() u: AuthUser, @Body() b: D.MergeProposalDto) { return this.governance.proposeMerge(u, b.entityType, b.sourceId, b.targetId, b.reason, b.evidenceRefs); }
  @Post('governance/proposals/unmerge') unmerge(@CurrentUser() u: AuthUser, @Body() b: D.UnmergeProposalDto) { return this.governance.proposeUnmerge(u, b.mergeRecordId, b.reason, b.evidenceRefs); }
  @Post('governance/proposals/correction') correction(@CurrentUser() u: AuthUser, @Body() b: D.CorrectionProposalDto) { return this.governance.proposeCorrection(u, b.entityType, b.id, b.changes, b.reason, b.evidenceRefs); }
  @Get('governance/proposals/:id') proposal(@CurrentUser() u: AuthUser, @Param('id') id: string) { return this.governance.proposal(u, id); }
  @Post('governance/proposals/:id/approve') @StepUp() approve(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() b: D.ApproveDto) { return this.governance.approve(u, id, b.contentHash); }
  @Post('governance/proposals/:id/reject') reject(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() b: D.RejectDto) { return this.governance.reject(u, id, b.note); }

  @Post('migration/dry-runs') async dryRun(@CurrentUser() u: AuthUser, @Body() b: D.DryRunDto) {
    if (!b.platformSource === !b.records) throw badRequest('MIGRATION_SOURCE', 'Send either platformSource or records');
    const records = b.platformSource ? await this.migration.discover(u, b.platformSource) : b.records!;
    return this.migration.dryRun(u, b.platformSource ?? 'SUBMITTED', records);
  }
  @Get('migration/runs/:id') report(@CurrentUser() u: AuthUser, @Param('id') id: string, @Query('decision') decision?: string) { return this.migration.report(u, id, decision ? String(decision) : undefined); }
  @Post('migration/runs/:id/proposals') migrationProposal(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() b: D.MigrationProposalDto) { return this.migration.propose(u, id, b.kind, b.reason, b.evidenceRefs); }
  @Post('migration/proposals/:id/approve') @StepUp() migrationApprove(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() b: D.ApproveDto) { return this.migration.approve(u, id, b.contentHash); }
}
