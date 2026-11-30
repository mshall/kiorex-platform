import { Global, Module } from '@nestjs/common';
import { RxChoiceController } from './rx-choice.controller';
import { RxChoiceService } from './rx-choice.service';
import { RxRelayRetentionService } from './rx-retention.service';
import { RxRelayController } from './rx-relay.controller';
import { RxRelayService } from './rx-relay.service';

@Global()
@Module({ controllers: [RxRelayController, RxChoiceController], providers: [RxRelayService, RxChoiceService, RxRelayRetentionService], exports: [RxRelayService] })
export class RxRelayModule {}
