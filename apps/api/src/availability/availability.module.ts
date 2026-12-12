import { Global, Module } from '@nestjs/common';
import { AvailabilityAdminController, AvailabilityPublicController } from './availability.controller';
import { AvailabilityService } from './availability.service';

@Global()
@Module({ controllers: [AvailabilityPublicController, AvailabilityAdminController], providers: [AvailabilityService], exports: [AvailabilityService] })
export class AvailabilityModule {}
