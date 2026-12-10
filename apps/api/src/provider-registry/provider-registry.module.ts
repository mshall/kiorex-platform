import { Module } from '@nestjs/common';
import { ProviderRegistryService } from './provider-registry.service';

@Module({ providers: [ProviderRegistryService], exports: [ProviderRegistryService] })
export class ProviderRegistryModule {}
