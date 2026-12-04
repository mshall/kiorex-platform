import { Global, Module } from '@nestjs/common';
import { HttpVerticalAdapter } from './verticals-http.adapter';
import { MockVerticalAdapter } from './verticals-mock.adapter';
import { VERTICAL_PORT } from './verticals.port';
import { VerticalsController } from './verticals.controller';
import { VerticalsService } from './verticals.service';
import { VerticalEventsService } from './vertical-events.service';
import { VerticalGrantsController } from './vertical-grants.controller';

/** VERTICALS_MODE=mock (default) or real. Real needs registered Dental and Radiology partners and the Kiorly Clinic client key, and has not been verified against a live product. */
@Global()
@Module({
  controllers: [VerticalsController, VerticalGrantsController],
  providers: [VerticalsService, VerticalEventsService, MockVerticalAdapter, HttpVerticalAdapter, { provide: VERTICAL_PORT, useFactory: (m: MockVerticalAdapter, h: HttpVerticalAdapter) => (process.env.VERTICALS_MODE === 'real' ? h : m), inject: [MockVerticalAdapter, HttpVerticalAdapter] }],
  exports: [VerticalsService, VerticalEventsService],
})
export class VerticalsModule {}
