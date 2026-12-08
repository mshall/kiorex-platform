import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { OpsOnly } from '../common/auth';
import { InsuranceControlService } from './insurance-control.service';

/** Insurance Control Center (ops). Reads only; no credential values; flag-gated. */
@ApiTags('insurance-control')
@OpsOnly()
@Controller('admin/insurance-control')
export class InsuranceControlController {
  constructor(private readonly svc: InsuranceControlService) {}

  @Get('partners')
  @ApiOperation({ summary: 'Egypt partner discovery registry (honest lifecycle statuses)' })
  partners() {
    return this.svc.partners();
  }

  @Get('adapters')
  @ApiOperation({ summary: 'Registered insurance adapters and capability maps' })
  adapters() {
    return this.svc.adapters();
  }

  @Get('health')
  @ApiOperation({ summary: 'Integration health (no live partner calls)' })
  health() {
    return this.svc.health();
  }
}
