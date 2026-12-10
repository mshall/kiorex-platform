import { Module } from '@nestjs/common';
import { ClaimsService } from './claims.service';
import { CredentialsService } from './credentials.service';
import { IdentitySupport } from './identity-support.service';
import { RelationshipsController } from './relationships.controller';
import { RelationshipsService } from './relationships.service';

/** OutboxModule and PrismaModule are global. */
@Module({
  controllers: [RelationshipsController],
  providers: [IdentitySupport, RelationshipsService, CredentialsService, ClaimsService],
  exports: [IdentitySupport, CredentialsService],
})
export class RelationshipsModule {}
