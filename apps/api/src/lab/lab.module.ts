import { Global, Module } from '@nestjs/common';
import { LabClient } from './lab.client';
import { LabController } from './lab.controller';
import { LabFacilityOpsController } from './lab-facility-ops.controller';
import { LabFacilityOpsService } from './lab-facility-ops.service';
import { LabOrderRelayService } from './lab-order-relay.service';
import { LabService } from './lab.service';
import { NurseLabClient } from './nurse-lab.client';
import { NurseLabRelayService } from './nurse-lab-relay.service';

@Global()
@Module({ controllers: [LabController, LabFacilityOpsController], providers: [LabClient, LabFacilityOpsService, LabOrderRelayService, LabService, NurseLabClient, NurseLabRelayService], exports: [LabService, NurseLabRelayService, LabClient] })
export class LabModule {}
