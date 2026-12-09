import { Module } from '@nestjs/common';
import { EmpiController } from './empi.controller';
import { EmpiService } from './empi.service';

@Module({ controllers: [EmpiController], providers: [EmpiService], exports: [EmpiService] })
export class EmpiModule {}
