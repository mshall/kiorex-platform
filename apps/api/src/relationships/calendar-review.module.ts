import { Module, type OnModuleInit } from '@nestjs/common';
import { ProfessionalCalendarService, ProfessionalModule } from '../professional/professional-public';
import { CredentialsService, RelationshipsModule } from './relationships-public';

/** Joins the two: the professional system depends on relationships, so relationships cannot import the calendar itself. */
@Module({ imports: [RelationshipsModule, ProfessionalModule] })
export class CalendarReviewModule implements OnModuleInit {
  constructor(private readonly credentials: CredentialsService, private readonly calendar: ProfessionalCalendarService) {}

  onModuleInit(): void {
    this.credentials.useBookings((practitionerId, from, to) => this.calendar.entries(practitionerId, from, to));
  }
}
