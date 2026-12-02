import { Module } from '@nestjs/common';
import { OpsController } from './ops.controller';
import { AuditIntegrityController } from './audit-integrity.controller';
import { AuditIntegrityService } from './audit-integrity.service';

@Module({ controllers: [OpsController, AuditIntegrityController], providers: [AuditIntegrityService], exports: [AuditIntegrityService] })
export class OpsModule {}
