import { Module } from '@nestjs/common';
import { PayModule } from '../pay/pay-public';
import { RaAgencyService } from './ra-agency.service';
import { RaCoreService } from './ra-core.service';
import { RaFinanceService } from './ra-finance.service';
import { RaOversightService } from './ra-oversight.service';
import { RevenueAssuranceController, RevenueAssurancePartnerController } from './revenue-assurance.controller';

@Module({
  imports: [PayModule],
  controllers: [RevenueAssuranceController, RevenueAssurancePartnerController],
  providers: [RaCoreService, RaFinanceService, RaOversightService, RaAgencyService],
  exports: [RaCoreService, RaFinanceService, RaOversightService, RaAgencyService],
})
export class RevenueAssuranceModule {}
