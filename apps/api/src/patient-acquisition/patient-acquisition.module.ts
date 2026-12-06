import { Module } from '@nestjs/common';
import { PatientAcquisitionController } from './patient-acquisition.controller';
import { PatientAcquisitionService } from './patient-acquisition.service';

@Module({
  controllers: [PatientAcquisitionController],
  providers: [PatientAcquisitionService],
  exports: [PatientAcquisitionService],
})
export class PatientAcquisitionModule {}
