import { Global, Module } from '@nestjs/common';
import { RxRelayController } from './rx-relay.controller';
import { RxRelayService } from './rx-relay.service';

@Global()
@Module({ controllers: [RxRelayController], providers: [RxRelayService], exports: [RxRelayService] })
export class RxRelayModule {}
