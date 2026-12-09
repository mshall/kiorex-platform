import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import type { AssuranceEvidenceKind } from '@kiorex/patient-identity';
import { AuthUser, CurrentUser, OpsOnly, StepUp, SuperAdminOnly } from '../common/auth';
import { badRequest } from '../common/errors';
import { EmpiService } from './empi.service';

const text = (v: unknown, field: string): string => {
  if (typeof v !== 'string' || !v.trim() || v.length > 200) throw badRequest('INVALID_INPUT', `${field} is required`);
  return v.trim();
};

/**
 * Identity Resolution Center and EMPI operations. Platform operators only; no search by name, phone or demographics, so there is no
 * cross-provider directory. Evidence verifier, timestamps and assurance level are never read from the request body.
 */
@Controller('admin/empi')
@OpsOnly()
export class EmpiController {
  constructor(private readonly empi: EmpiService) {}

  @Post('masters')
  create(@CurrentUser() u: AuthUser) { return this.empi.createMaster(u.sub); }

  @Get('masters/:kupid/assurance')
  assurance(@Param('kupid') kupid: string) { return this.empi.assess(kupid); }

  @Post('masters/:kupid/evidence') @StepUp()
  evidence(@CurrentUser() u: AuthUser, @Param('kupid') kupid: string, @Body() b: Record<string, unknown>) {
    return this.empi.recordEvidence(u.sub, kupid, {
      sourceRef: text(b.sourceRef, 'sourceRef'), kind: text(b.kind, 'kind') as AssuranceEvidenceKind, method: text(b.method, 'method'),
      holderBound: b.holderBound === true, validDays: typeof b.validDays === 'number' ? b.validDays : undefined,
    });
  }

  @Post('evidence/:evidenceId/revoke') @HttpCode(200) @StepUp()
  revoke(@CurrentUser() u: AuthUser, @Param('evidenceId') id: string, @Body() b: Record<string, unknown>) { return this.empi.revokeEvidence(u.sub, id, text(b.reason, 'reason')); }

  @Post('masters/:kupid/documents') @StepUp()
  document(@CurrentUser() u: AuthUser, @Param('kupid') kupid: string, @Body() b: Record<string, unknown>) {
    return this.empi.bindDocument(u.sub, kupid, { namespace: text(b.namespace, 'namespace'), documentType: text(b.documentType, 'documentType'), valueBlindIndex: text(b.valueBlindIndex, 'valueBlindIndex') });
  }

  @Post('mappings') @StepUp()
  link(@CurrentUser() u: AuthUser, @Body() b: Record<string, unknown>) {
    return this.empi.linkLocal(u.sub, { kupid: text(b.kupid, 'kupid'), orgRef: text(b.orgRef, 'orgRef'), localPatientRef: text(b.localPatientRef, 'localPatientRef') });
  }

  @Post('mappings/:mappingId/revoke') @HttpCode(200) @StepUp()
  unlink(@CurrentUser() u: AuthUser, @Param('mappingId') id: string, @Body() b: Record<string, unknown>) { return this.empi.unlink(u.sub, id, text(b.reason, 'reason')); }

  @Post('mappings/resolve') @HttpCode(200)
  resolve(@CurrentUser() u: AuthUser, @Body() b: Record<string, unknown>) { return this.empi.resolve(u.sub, text(b.orgRef, 'orgRef'), text(b.localPatientRef, 'localPatientRef')); }

  @Get('proposals')
  proposals(@Query('status') status?: string) { return this.empi.listProposals(status); }

  @Post('proposals') @StepUp()
  propose(@CurrentUser() u: AuthUser, @Body() b: Record<string, unknown>) {
    const kind = b.kind === 'UNMERGE' ? 'UNMERGE' : b.kind === 'MERGE' ? 'MERGE' : null;
    if (!kind) throw badRequest('INVALID_INPUT', 'kind must be MERGE or UNMERGE');
    return this.empi.propose(u.sub, {
      kind, reason: text(b.reason, 'reason'),
      ...(kind === 'MERGE' ? { sourceKupid: text(b.sourceKupid, 'sourceKupid'), survivorKupid: text(b.survivorKupid, 'survivorKupid') } : { mergeId: text(b.mergeId, 'mergeId') }),
    });
  }

  @Post('proposals/:proposalId/approve') @HttpCode(200) @StepUp() @SuperAdminOnly()
  approve(@CurrentUser() u: AuthUser, @Param('proposalId') id: string) { return this.empi.decide(u.sub, id, 'APPROVE'); }

  @Post('proposals/:proposalId/reject') @HttpCode(200) @StepUp()
  reject(@CurrentUser() u: AuthUser, @Param('proposalId') id: string) { return this.empi.decide(u.sub, id, 'REJECT'); }
}
