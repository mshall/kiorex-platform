import { Module } from '@nestjs/common';
import { ProfessionalAccessService } from './access.service';
import { BookingCalendarService } from './booking-calendar.service';
import { ProfessionalCalendarService } from './calendar.service';
import { ProfessionalFinanceService } from './finance.service';
import { ProfessionalOpsController, ProfessionalOrganizationController, ProfessionalProductController, ProfessionalPublicController, ProfessionalSelfController } from './professional.controller';
import { ProfessionalProfileService } from './profile.service';
import { ProfessionalWorkspaceService } from './workspace.service';

/** BookingModule and ControlPlaneModule are global. */
@Module({
  controllers: [ProfessionalSelfController, ProfessionalOrganizationController, ProfessionalProductController, ProfessionalPublicController, ProfessionalOpsController],
  providers: [ProfessionalAccessService, ProfessionalCalendarService, ProfessionalFinanceService, ProfessionalProfileService, ProfessionalWorkspaceService, BookingCalendarService],
  exports: [ProfessionalCalendarService, ProfessionalFinanceService, ProfessionalWorkspaceService],
})
export class ProfessionalModule {}
