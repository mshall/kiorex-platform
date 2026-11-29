import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiExcludeController, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { AuthUser, CurrentUser, OpsOnly } from '../common/auth';
import { PrismaService } from '../prisma/prisma.service';
import { RxRelayService } from './rx-relay.service';

class BindBody {
  @IsString() @MinLength(1) @MaxLength(200) clinicId!: string;
  @IsString() @MinLength(1) @MaxLength(200) encounterId!: string;
  @IsString() @MinLength(1) @MaxLength(100) registrationId!: string;
  @IsOptional() @IsIn(['OPS']) source?: 'OPS';
}

/** eRx relay monitor for Kiorex ops (admin-visible failure state): stats, list, replay, dismiss and an explicit "send this prescription to that pharmacy". Ids and closed codes only; never a payload. */
@ApiTags('ops')
@ApiExcludeController()
@OpsOnly()
@Controller('admin/rx-relay')
export class RxRelayController {
  constructor(private readonly relay: RxRelayService, private readonly prisma: PrismaService) {}

  @Get() async list(@Query('status') status?: string, @Query('registrationId') registrationId?: string, @Query('clinicId') clinicId?: string, @Query('take') take?: string) {
    return { stats: await this.relay.stats(), items: await this.relay.list({ status, registrationId, clinicId, take: take ? Number(take) : undefined }) };
  }
  @Get('stats') stats() { return this.relay.stats(); }

  @Post(':id/replay') @HttpCode(200) async replay(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    await this.prisma.auditLog.create({ data: { actor: u.sub, action: 'rx_relay.replay', resource: 'RxRelayDelivery', resourceId: id } });
    return this.relay.replay(id);
  }
  @Post(':id/dismiss') @HttpCode(200) async dismiss(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    await this.prisma.auditLog.create({ data: { actor: u.sub, action: 'rx_relay.dismiss', resource: 'RxRelayDelivery', resourceId: id } });
    return this.relay.dismiss(id);
  }
  @Post('bind') @HttpCode(200) bind(@CurrentUser() u: AuthUser, @Body() b: BindBody) {
    return this.relay.bind({ clinicId: b.clinicId, encounterId: b.encounterId, registrationId: b.registrationId, source: 'OPS', actor: u.sub });
  }
}
