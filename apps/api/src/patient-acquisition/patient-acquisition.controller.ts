import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsOptional } from 'class-validator';
import { Public } from '../common/auth';
import { RequiresFlag } from '../control-plane/control-plane-public';
import { PATIENT_ACQUISITION_ACTIVATION_FLAG, PatientAcquisitionService } from './patient-acquisition.service';

export class ActivationRedeemBody {
  @IsBoolean() signedIn!: boolean;
  @IsOptional() @IsBoolean() alreadyLinked?: boolean;
  @IsBoolean() consentGranted!: boolean;
}

const OBJ = { schema: { type: 'object', additionalProperties: true } } as const;

/**
 * ADR-110 patient marketplace activation (public token = key).
 * Gated by launch-locked `kiorex.patient_acquisition_activation` (OFF → 403 FEATURE_DISABLED).
 */
@ApiTags('patient-acquisition')
@Controller('patient-acquisition')
@RequiresFlag(PATIENT_ACQUISITION_ACTIVATION_FLAG)
export class PatientAcquisitionController {
  constructor(private readonly svc: PatientAcquisitionService) {}

  @Public()
  @Get('activate/:token')
  @ApiOperation({ summary: 'PHI-free activation landing payload for a signed claim token' })
  @ApiOkResponse(OBJ)
  view(@Param('token') token: string) {
    return this.svc.view(token);
  }

  @Public()
  @Post('activate/:token/redeem-preview')
  @HttpCode(200)
  @ApiOperation({ summary: 'Decide CREATE_ACCOUNT vs LINK_EXISTING without creating accounts' })
  @ApiOkResponse(OBJ)
  redeem(@Param('token') token: string, @Body() b: ActivationRedeemBody) {
    return this.svc.redeemPreview(token, {
      signedIn: b.signedIn,
      alreadyLinked: b.alreadyLinked === true,
      consentGranted: b.consentGranted,
    });
  }
}
