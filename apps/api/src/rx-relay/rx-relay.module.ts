import { Global, Module } from '@nestjs/common';
import { RxChoiceController } from './rx-choice.controller';
import { RxChoiceService } from './rx-choice.service';
import { RxRelayRetentionService } from './rx-retention.service';
import { RxRelayController } from './rx-relay.controller';
import { RxConsentController } from './rx-consent.controller';
import { RxRelayMetricsService } from './rx-metrics.service';
import { RxRelayService } from './rx-relay.service';

@Global()
@Module({ controllers: [RxRelayController, RxChoiceController, RxConsentController], providers: [RxRelayService, RxChoiceService, RxRelayRetentionService, RxRelayMetricsService], exports: [RxRelayService] })
export class RxRelayModule {}
