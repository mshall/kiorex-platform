import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequiresFlag } from '../control-plane/control-plane-public';
import { SURGICAL_CARE_FLAG, SURGICAL_TRAVEL_FLAG, SurgicalCareService } from './surgical-care.service';

const OBJ = { schema: { type: 'object', additionalProperties: true } } as const;

/**
 * Surgical Care & Medical Travel API (Wave 1–2 scaffold).
 * Launch-locked OFF → 403 FEATURE_DISABLED. No live travel booking, payments, or clinical AI.
 */
@ApiTags('surgical-care')
@Controller('surgical-care')
@RequiresFlag(SURGICAL_CARE_FLAG)
export class SurgicalCareController {
  constructor(private readonly svc: SurgicalCareService) {}

  @Get('procedures')
  @ApiOperation({ summary: 'List published surgical procedures for a market (synthetic/catalogue)' })
  @ApiOkResponse(OBJ)
  procedures(@Query('market') market?: string) {
    return this.svc.listPublishedProcedures(market ?? 'EG');
  }

  @Post('cases')
  @ApiOperation({ summary: 'Create a surgical inquiry / case intake (synthetic; no diagnosis)' })
  @ApiOkResponse(OBJ)
  createCase(
    @Body()
    body: {
      market?: string;
      patientSub?: string;
      procedureId?: string;
      operatingModel?: string;
      preferredLanguage?: string;
      intakeJson?: Record<string, unknown>;
    },
  ) {
    return this.svc.createInquiry(body ?? {});
  }

  @Get('cases/:id')
  @ApiOperation({ summary: 'Get surgical case by id' })
  @ApiOkResponse(OBJ)
  getCase(@Param('id') id: string) {
    return this.svc.getCase(id);
  }

  @Post('cases/:id/coordinator')
  @ApiOperation({ summary: 'Assign case coordinator' })
  @ApiOkResponse(OBJ)
  assign(@Param('id') id: string, @Body() body: { coordinatorRef: string }) {
    return this.svc.assignCoordinator(id, body.coordinatorRef);
  }

  @Post('cases/:id/clinical-consent')
  @ApiOperation({ summary: 'Record clinician-authorized clinical consent (distinct from quotation acceptance)' })
  @ApiOkResponse(OBJ)
  consent(@Param('id') id: string, @Body() body: { clinicianRef: string }) {
    return this.svc.recordClinicalConsent(id, body.clinicianRef);
  }

  @Post('ai/assist')
  @ApiOperation({ summary: 'Evaluate AI admin-assist intent (never approves surgery)' })
  @ApiOkResponse(OBJ)
  aiAssist(@Body() body: { intent: string; role: string; untrustedText?: string; toolName?: string }) {
    return this.svc.evaluateAiAssist(body);
  }
}

@ApiTags('surgical-care-travel')
@Controller('surgical-care/travel')
@RequiresFlag(SURGICAL_TRAVEL_FLAG)
export class SurgicalTravelController {
  constructor(private readonly svc: SurgicalCareService) {}

  @Post('reservations')
  @ApiOperation({ summary: 'Record a MANUAL-mode accommodation or transport reservation (no live partner API)' })
  @ApiOkResponse(OBJ)
  create(
    @Body()
    body: {
      caseId: string;
      kind: 'ACCOMMODATION' | 'TRANSPORT';
      partnerId: string;
      payload: Record<string, unknown>;
    },
  ) {
    return this.svc.createManualTravelReservation(body);
  }
}
