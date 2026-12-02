import { Module } from '@nestjs/common';
import { CommsController } from './comms.controller';
import { CommsProductGuard } from './comms.guard';
import { CommsService } from './comms.service';

@Module({ controllers: [CommsController], providers: [CommsService, CommsProductGuard], exports: [CommsService] })
export class CommsModule {}
