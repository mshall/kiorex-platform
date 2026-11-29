import { Global, Module } from '@nestjs/common';
import { DiagnosticsController } from './diagnostics.controller';
import { DiagnosticsService } from './diagnostics.service';
import { ExternalOrderGuard } from './external-order.guard';
import { LabOrdersService } from './lab-orders.service';
import { WalletService } from './wallet.service';

@Global()
@Module({ controllers: [DiagnosticsController], providers: [DiagnosticsService, WalletService, LabOrdersService, ExternalOrderGuard], exports: [WalletService, DiagnosticsService, LabOrdersService] })
export class DiagnosticsModule {}
