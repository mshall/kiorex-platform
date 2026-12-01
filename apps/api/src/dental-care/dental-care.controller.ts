import { Body, Controller, Delete, Get, Headers, HttpCode, Param, Post } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { AuthUser, CurrentUser } from '../common/auth';
import { RequiresFlag } from '../control-plane/control-plane-public';
import { DentalCareService } from './dental-care.service';

const OBJ = { schema: { type: 'object', additionalProperties: true } } as const;
export class DentalLinkBody { @IsString() @MaxLength(80) orgRef!: string; @IsString() @MaxLength(20) code!: string }
export class DentalRequestBody { @IsOptional() @IsString() @MaxLength(200) note?: string }
const key = (h?: string) => (h && /^[A-Za-z0-9_.:~-]{8,120}$/.test(h) ? h : `kx-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);

/** Patient app plane for Kiorly Dental. Link, read and request are behind the launch-locked `dental.patient_app`; listing and revoking your own links is always possible. */
@ApiTags('dental-care')
@Controller()
export class DentalCareController {
  constructor(private readonly svc: DentalCareService) {}
  @Post('me/dental/links') @HttpCode(201) @RequiresFlag('dental.patient_app') @ApiOperation({ summary: 'Link my account to my dental clinic record with the one-time code the clinic gave me' }) @ApiOkResponse(OBJ)
  link(@CurrentUser() u: AuthUser, @Body() b: DentalLinkBody, @Headers('idempotency-key') k?: string) { return this.svc.link(u.sub, b, key(k)); }
  @Get('me/dental/links') @ApiOperation({ summary: 'My linked dental clinics' }) @ApiOkResponse(OBJ)
  links(@CurrentUser() u: AuthUser) { return this.svc.links(u.sub).then((items) => ({ items })); }
  @Get('me/dental') @RequiresFlag('dental.patient_app') @ApiOperation({ summary: 'My dental care: plan, visits and recalls from each linked clinic (read live, never stored)' }) @ApiOkResponse(OBJ)
  home(@CurrentUser() u: AuthUser) { return this.svc.home(u.sub); }
  @Post('me/dental/links/:id/appointment-request') @HttpCode(200) @RequiresFlag('dental.patient_app') @ApiOperation({ summary: 'Ask the clinic for a visit (the clinic books it; nothing is booked by the app)' }) @ApiOkResponse(OBJ)
  request(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() b: DentalRequestBody, @Headers('idempotency-key') k?: string) { return this.svc.requestAppointment(u.sub, id, b?.note, key(k)); }
  @Delete('me/dental/links/:id') @HttpCode(200) @ApiOperation({ summary: 'Unlink a clinic (always allowed)' }) @ApiOkResponse(OBJ)
  revoke(@CurrentUser() u: AuthUser, @Param('id') id: string, @Headers('idempotency-key') k?: string) { return this.svc.revoke(u.sub, id, key(k)); }
}
