import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../entities/user.entity';
import { BillingController } from './billing.controller';

@Module({
  imports: [TypeOrmModule.forFeature([User])],
  controllers: [BillingController],
})
export class BillingModule {}
