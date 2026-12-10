import { Module } from '@nestjs/common';
import { OpsController } from './ops.controller';
import { AuditIntegrityController } from './audit-integrity.controller';
import { AuditIntegrityService } from './audit-integrity.service';
import { InternalDashboardsController } from './internal-dashboards.controller';
import { InternalDashboardsService } from './internal-dashboards.service';
import { DashboardLayoutController, PatientDashboardLayoutController } from './dashboard-layout.controller';

@Module({ controllers: [OpsController, AuditIntegrityController, InternalDashboardsController, DashboardLayoutController, PatientDashboardLayoutController], providers: [AuditIntegrityService, InternalDashboardsService], exports: [AuditIntegrityService] })
export class OpsModule {}
