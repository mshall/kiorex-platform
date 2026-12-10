import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, OpsOnly, StepUp, type AuthUser } from '../common/auth';
import { badRequest } from '../common/errors';
import { RequiresFlag } from '../control-plane/control-plane-public';
import { PrismaService } from '../prisma/prisma.service';
import { ClaimsService } from './claims.service';
import { CredentialsService } from './credentials.service';
import { IdentitySupport, type Ref } from './identity-support.service';
import { RelationshipsService } from './relationships.service';
import { ENTITY_KINDS } from './relationship-rules';
import * as D from './relationships.dto';

export const IDENTITY_RELATIONSHIPS_FLAG = 'kiorex.identity_relationships';
const OBJ = { schema: { type: 'object', additionalProperties: true } } as const;
const LIST = { schema: { type: 'array', items: { type: 'object', additionalProperties: true } } } as const;

const ref = (kind?: string, id?: string): Ref | undefined => {
  if (!kind && !id) return undefined;
  if (!kind || !id || !(ENTITY_KINDS as readonly string[]).includes(String(kind))) throw badRequest('IDENTITY_REFERENCE_INVALID', 'kind and id go together');
  return { kind: String(kind), id: String(id) };
};

/** Who may do what to a given record is decided in the services; the decorators only add role and step-up floors. */
@ApiTags('identity')
@ApiBearerAuth()
@Controller('identity')
@RequiresFlag(IDENTITY_RELATIONSHIPS_FLAG)
export class RelationshipsController {
  constructor(
    private readonly relationships: RelationshipsService,
    private readonly credentials: CredentialsService,
    private readonly claims: ClaimsService,
    private readonly support: IdentitySupport,
    private readonly prisma: PrismaService,
  ) {}

  @Post('relationships') @ApiOperation({ summary: 'Request a relationship for yourself or an organisation you manage' }) @ApiOkResponse(OBJ)
  request(@CurrentUser() u: AuthUser, @Body() body: D.RelationshipRequestDto) { return this.relationships.request(u, body); }

  @Get('relationships') @ApiOperation({ summary: 'Relationships of the caller, or of an entity the caller manages' }) @ApiOkResponse(LIST)
  list(@CurrentUser() u: AuthUser, @Query('kind') kind?: string, @Query('id') id?: string) { return this.relationships.list(u, ref(kind, id)); }

  @Get('relationships/:id') @ApiOperation({ summary: 'One relationship with its history (parties and operations only)' }) @ApiOkResponse(OBJ)
  get(@CurrentUser() u: AuthUser, @Param('id') id: string) { return this.relationships.get(u, id); }

  @Post('relationships/:id/decision') @ApiOperation({ summary: 'Counterparty or operations approve or reject' }) @ApiOkResponse(OBJ)
  decide(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() body: D.RelationshipDecisionDto) { return this.relationships.decide(u, id, body); }

  @Post('relationships/:id/status') @ApiOperation({ summary: 'Suspend, reinstate, revoke or terminate' }) @ApiOkResponse(OBJ)
  status(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() body: D.RelationshipStatusDto) { return this.relationships.change(u, id, body); }

  @Post('authorize') @ApiOperation({ summary: 'May the caller do this in this organisation, facility or branch now?' }) @ApiOkResponse(OBJ)
  authorize(@CurrentUser() u: AuthUser, @Body() body: D.AuthorizeDto) {
    const { permission, ...context } = body;
    return this.support.authorize(this.prisma, u.sub, permission, context);
  }

  @Post('credentials') @ApiOperation({ summary: 'Submit a credential (not valid until verified)' }) @ApiOkResponse(OBJ)
  submitCredential(@CurrentUser() u: AuthUser, @Body() body: D.CredentialSubmitDto) { return this.credentials.submit(u, body); }

  @Get('credentials') @ApiOperation({ summary: 'Credentials of the caller or a managed entity' }) @ApiOkResponse(LIST)
  async listCredentials(@CurrentUser() u: AuthUser, @Query('kind') kind?: string, @Query('id') id?: string) {
    return this.credentials.list(u, ref(kind, id) ?? { kind: 'ACCOUNT', id: u.sub });
  }

  @Post('credentials/:id/status') @OpsOnly() @StepUp() @ApiOperation({ summary: 'Operations verify, reject, suspend or revoke' }) @ApiOkResponse(OBJ)
  credentialStatus(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() body: D.CredentialStatusDto) { return this.credentials.setStatus(u, id, body); }

  @Post('claims') @OpsOnly() @StepUp() @ApiOperation({ summary: 'Issue a single-use claim for a professional record' }) @ApiOkResponse(OBJ)
  issueClaim(@CurrentUser() u: AuthUser, @Body() body: D.ClaimIssueDto) { return this.claims.issue(u, body); }

  @Post('claims/redeem') @ApiOperation({ summary: 'Claim a professional record with identity evidence' }) @ApiOkResponse(OBJ)
  redeemClaim(@CurrentUser() u: AuthUser, @Body() body: D.ClaimRedeemDto) { return this.claims.redeem(u, body); }

  @Post('claims/:id/decision') @OpsOnly() @StepUp() @ApiOperation({ summary: 'Operations approve, reject or revoke a claim' }) @ApiOkResponse(OBJ)
  decideClaim(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() body: D.ClaimDecisionDto) { return this.claims.decide(u, id, body); }
}
