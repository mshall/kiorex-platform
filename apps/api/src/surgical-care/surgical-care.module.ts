import { Module } from '@nestjs/common';
import { SurgicalCareController, SurgicalTravelController } from './surgical-care.controller';
import { SurgicalCareService } from './surgical-care.service';

@Module({
  controllers: [SurgicalCareController, SurgicalTravelController],
  providers: [SurgicalCareService],
  exports: [SurgicalCareService],
})
export class SurgicalCareModule {}
