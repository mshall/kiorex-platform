import { Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser, Public } from '../common/auth';
import { RequiresFlag } from '../control-plane/control-plane-public';
import { PATIENT_ACQUISITION_ACTIVATION_FLAG, PatientAcquisitionService } from './patient-acquisition.service';

const OBJ = { schema: { type: 'object', additionalProperties: true } } as const;

/**
 * ADR-110 patient marketplace activation (public token = key for landing view only).
 * Gated by launch-locked `kiorex.patient_acquisition_activation` (OFF → 403 FEATURE_DISABLED).
 *
 * Final-closure W1: redeem-preview is authenticated and ignores client auth/consent claims.
 */
@ApiTags('patient-acquisition')
@Controller('patient-acquisition')
@RequiresFlag(PATIENT_ACQUISITION_ACTIVATION_FLAG)
export class PatientAcquisitionController {
  constructor(private readonly svc: PatientAcquisitionService) {}

  @Public()
  @Get('activate/:token')
  @ApiOperation({ summary: 'PHI-free activation landing payload for a signed claim token (presentation only)' })
  @ApiOkResponse(OBJ)
  view(@Param('token') token: string) {
    return this.svc.view(token);
  }

  @Post('activate/:token/redeem-preview')
  @HttpCode(200)
  @ApiOperation({
    summary:
      'Decide CREATE_ACCOUNT vs LINK_EXISTING from server identity + consent + ActivationRedemption ledger (no client trust body; does not write ledger)',
  })
  @ApiOkResponse(OBJ)
  redeem(@Param('token') token: string, @CurrentUser() user: AuthUser) {
    return this.svc.redeemPreview(token, user);
  }

  @Post('activate/:token/redeem')
  @HttpCode(200)
  @ApiOperation({
    summary:
      'Confirm activation: CAS-insert ActivationRedemption by jti (verified link / redeem intent). Does not create Passport accounts.',
  })
  @ApiOkResponse(OBJ)
  redeemConfirm(@Param('token') token: string, @CurrentUser() user: AuthUser) {
    return this.svc.redeemConfirm(token, user);
  }
}
