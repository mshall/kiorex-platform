import { Global, Module } from '@nestjs/common';
import { ImagingController } from './imaging.controller';
import { MockImagingAdapter } from './imaging-mock.adapter';
import { IMAGING_PORT } from './imaging.port';
import { ImagingService } from './imaging.service';

/** The port is the MOCK adapter until a real Kiorly Radiology adapter is approved (R-P0-10: mocked integrations only). */
@Global()
@Module({ controllers: [ImagingController], providers: [ImagingService, MockImagingAdapter, { provide: IMAGING_PORT, useExisting: MockImagingAdapter }], exports: [ImagingService] })
export class ImagingModule {}
