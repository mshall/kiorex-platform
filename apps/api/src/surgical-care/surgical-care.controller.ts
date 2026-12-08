import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequiresFlag } from '../control-plane/control-plane-public';
import { SURGICAL_CARE_FLAG, SURGICAL_TRAVEL_FLAG, SurgicalCareService } from './surgical-care.service';

const OBJ = { schema: { type: 'object', additionalProperties: true } } as const;

@ApiTags('surgical-care')
@Controller('surgical-care')
@RequiresFlag(SURGICAL_CARE_FLAG)
export class SurgicalCareController {
  constructor(private readonly svc: SurgicalCareService) {}

  @Get('procedures')
  @ApiOperation({ summary: 'List published surgical procedures for a market' })
  @ApiOkResponse(OBJ)
  procedures(@Query('market') market?: string, @Query('specialty') specialty?: string) {
    return this.svc.listPublishedProcedures(market ?? 'EG', specialty);
  }

  @Post('procedures/draft')
  @ApiOperation({ summary: 'Upsert a procedure catalogue draft (ops)' })
  @ApiOkResponse(OBJ)
  draftProc(@Body() body: Record<string, unknown>) {
    return this.svc.upsertProcedureDraft(body as any);
  }

  @Post('procedures/:procedureId/publish')
  @ApiOperation({ summary: 'Publish a procedure for a market after clinical review' })
  @ApiOkResponse(OBJ)
  publishProc(
    @Param('procedureId') procedureId: string,
    @Body() body: { market: string; clinicalReviewBy: string },
  ) {
    return this.svc.publishProcedure(procedureId, body.market, body.clinicalReviewBy);
  }

  @Get('packages/compare')
  @ApiOperation({ summary: 'Compare published package templates by templateId' })
  @ApiOkResponse(OBJ)
  compare(@Query('ids') ids?: string) {
    return this.svc.comparePackages((ids ?? '').split(',').map((s) => s.trim()).filter(Boolean));
  }

  @Post('packages')
  @ApiOperation({ summary: 'Create package template draft' })
  @ApiOkResponse(OBJ)
  createPkg(@Body() body: Record<string, unknown>) {
    return this.svc.createPackageTemplate(body as any);
  }

  @Post('packages/:id/publish')
  @ApiOperation({ summary: 'Publish package template (immutable version)' })
  @ApiOkResponse(OBJ)
  publishPkg(@Param('id') id: string) {
    return this.svc.publishPackageTemplate(id);
  }

  @Post('cases')
  @ApiOperation({ summary: 'Create surgical inquiry / case intake (no diagnosis)' })
  @ApiOkResponse(OBJ)
  createCase(@Body() body: Record<string, unknown>) {
    return this.svc.createInquiry(body as any);
  }

  @Get('cases')
  @ApiOperation({ summary: 'List cases (ops / coordinator queues)' })
  @ApiOkResponse(OBJ)
  listCases(
    @Query('market') market?: string,
    @Query('journeyStatus') journeyStatus?: string,
    @Query('coordinatorRef') coordinatorRef?: string,
  ) {
    return this.svc.listCases({ market, journeyStatus, coordinatorRef });
  }

  @Get('cases/:id')
  @ApiOperation({ summary: 'Get surgical case' })
  @ApiOkResponse(OBJ)
  getCase(@Param('id') id: string) {
    return this.svc.getCase(id);
  }

  @Get('cases/:id/workspace')
  @ApiOperation({ summary: 'Patient/coordinator case workspace payload' })
  @ApiOkResponse(OBJ)
  workspace(@Param('id') id: string) {
    return this.svc.caseWorkspace(id);
  }

  @Post('cases/:id/coordinator')
  @ApiOperation({ summary: 'Assign case coordinator' })
  @ApiOkResponse(OBJ)
  assign(@Param('id') id: string, @Body() body: { coordinatorRef: string }) {
    return this.svc.assignCoordinator(id, body.coordinatorRef);
  }

  @Post('cases/:id/assessment')
  @ApiOperation({ summary: 'Set clinician assessment outcome' })
  @ApiOkResponse(OBJ)
  assessment(@Param('id') id: string, @Body() body: { state: string; actor: string }) {
    return this.svc.setClinicalAssessment(id, body.state as any, body.actor as any);
  }

  @Post('cases/:id/clinical-consent')
  @ApiOperation({ summary: 'Record clinical consent (distinct from quotation acceptance)' })
  @ApiOkResponse(OBJ)
  consent(@Param('id') id: string, @Body() body: { clinicianRef: string }) {
    return this.svc.recordClinicalConsent(id, body.clinicianRef);
  }

  @Post('cases/:id/readiness/approve')
  @ApiOperation({ summary: 'Clinician-only medical readiness approval' })
  @ApiOkResponse(OBJ)
  readiness(@Param('id') id: string, @Body() body: Record<string, unknown>) {
    return this.svc.approveMedicalReadiness({ caseId: id, ...(body as any), actor: 'CLINICIAN' });
  }

  @Post('cases/:id/payment-fixture')
  @ApiOperation({ summary: 'Record fixture deposit callback (idempotent; not live Pay)' })
  @ApiOkResponse(OBJ)
  payFixture(@Param('id') id: string, @Body() body: { paymentRef: string; seenRefs?: string[] }) {
    return this.svc.recordPaymentFixture(id, body.paymentRef, body.seenRefs ?? []);
  }

  @Post('cases/:id/insurance')
  @ApiOperation({ summary: 'Set insurance domain state (UNKNOWN until verified)' })
  @ApiOkResponse(OBJ)
  insurance(@Param('id') id: string, @Body() body: { state: string }) {
    return this.svc.setInsuranceState(id, body.state as any);
  }

  @Post('cases/:id/quotations')
  @ApiOperation({ summary: 'Issue personalized quotation from published template' })
  @ApiOkResponse(OBJ)
  issueQuote(@Param('id') id: string, @Body() body: Record<string, unknown>) {
    return this.svc.issueQuotation({ caseId: id, ...(body as any) });
  }

  @Post('quotations/:quotationId/accept')
  @ApiOperation({ summary: 'Patient accepts quotation (not clinical consent)' })
  @ApiOkResponse(OBJ)
  acceptQuote(
    @Param('quotationId') quotationId: string,
    @Body() body: { actor: 'PATIENT' | 'GUARDIAN' | 'REPRESENTATIVE'; on: string },
  ) {
    return this.svc.acceptQuotation(quotationId, body.actor, body.on);
  }

  @Post('cases/:id/complication')
  @ApiOperation({ summary: 'Escalate clinical complication (never blocked by payment disputes)' })
  @ApiOkResponse(OBJ)
  complication(@Param('id') id: string, @Body() body: { reporter?: string }) {
    return this.svc.reportComplication(id, (body.reporter as any) ?? 'PATIENT');
  }

  @Post('cases/:id/companions')
  @ApiOperation({ summary: 'Register companion without clinical access' })
  @ApiOkResponse(OBJ)
  companion(@Param('id') id: string, @Body() body: { companionRef: string; accessToClinical?: boolean }) {
    return this.svc.registerCompanion({
      caseId: id,
      companionRef: body.companionRef,
      accessToClinical: Boolean(body.accessToClinical),
    });
  }

  @Post('cases/:id/travel-clearance')
  @ApiOperation({ summary: 'Clinician travel clearance (no day-count rules)' })
  @ApiOkResponse(OBJ)
  clearance(@Param('id') id: string, @Body() body: { clinicianApproved: boolean; actor: string }) {
    void id;
    return { caseId: id, clearance: this.svc.travelClearance(body as any) };
  }

  @Get('ops/control-center')
  @ApiOperation({ summary: 'Surgical operations control center queues' })
  @ApiOkResponse(OBJ)
  ops(@Query('market') market?: string) {
    return this.svc.opsControlCenter(market);
  }

  @Post('ai/assist')
  @ApiOperation({ summary: 'Evaluate AI admin-assist intent (never approves surgery)' })
  @ApiOkResponse(OBJ)
  aiAssist(@Body() body: { intent: string; role: string; untrustedText?: string; toolName?: string }) {
    return this.svc.evaluateAiAssist(body);
  }

  @Post('finance/scenario')
  @ApiOperation({ summary: 'Illustrative commercial scenario planner (not investor forecast)' })
  @ApiOkResponse(OBJ)
  scenario(@Body() body: Record<string, unknown>) {
    return this.svc.commercialScenario(body as any);
  }

  @Post('finance/refund-preview')
  @ApiOperation({ summary: 'Component-level refund preview' })
  @ApiOkResponse(OBJ)
  refund(@Body() body: { lines: unknown[]; reason: string }) {
    return this.svc.refundPreview(body.lines as any, body.reason as any);
  }

  @Post('finance/economics')
  @ApiOperation({ summary: 'Case unit economics (GMV ≠ platform revenue)' })
  @ApiOkResponse(OBJ)
  economics(@Body() body: { snapshot: Record<string, unknown>; costs?: Record<string, unknown> }) {
    return this.svc.caseEconomics(body.snapshot as any, (body.costs ?? {}) as any);
  }
}

@ApiTags('surgical-care-travel')
@Controller('surgical-care/travel')
@RequiresFlag(SURGICAL_TRAVEL_FLAG)
export class SurgicalTravelController {
  constructor(private readonly svc: SurgicalCareService) {}

  @Post('reservations')
  @ApiOperation({ summary: 'MANUAL-mode accommodation or transport reservation' })
  @ApiOkResponse(OBJ)
  create(@Body() body: Record<string, unknown>) {
    return this.svc.createManualTravelReservation(body as any);
  }

  @Post('disruptions')
  @ApiOperation({ summary: 'Plan journey disruption (no auto medical reschedule)' })
  @ApiOkResponse(OBJ)
  disrupt(@Body() body: { kind: string; caseRef: string }) {
    return this.svc.planDisruption(body.kind as any, body.caseRef);
  }
}
