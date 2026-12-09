import { Module } from '@nestjs/common';
import { SurgicalCareController, SurgicalTravelController } from './surgical-care.controller';
import { SurgicalCareService } from './surgical-care.service';

/** PayModule is global: the service subscribes to Kiorly Pay subject events (SURGICAL_CASE) through PayOrchestratorService. */
@Module({
  controllers: [SurgicalCareController, SurgicalTravelController],
  providers: [SurgicalCareService],
  exports: [SurgicalCareService],
})
export class SurgicalCareModule {}
