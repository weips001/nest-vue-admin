import { DatabaseModule } from '@app/database';
import { Module } from '@nestjs/common';
import { MemberService } from './member.service';
@Module({
  imports: [DatabaseModule],
  providers: [MemberService],
  exports: [MemberService],
})
export class MemberModule {}
export * from './member.service';
export * from './member.types';
