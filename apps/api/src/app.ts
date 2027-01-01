import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { Database } from './database';
import { HealthController } from './health';
import { AuditService } from './audit';
import { AuthController, AuthService, CsrfGuard, SessionGuard } from './auth';
import { PlatformController, PlatformService } from './platform';
import { HospitalController, HospitalService } from './hospital';
import { SearchController, SearchService } from './search';

@Module({
  imports: [
    JwtModule.registerAsync({
      useFactory: () => {
        const secret = process.env.JWT_SECRET;
        if (!secret || secret.length < 32) throw new Error('JWT_SECRET must contain at least 32 characters');
        return { secret };
      }
    }),
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 300 }])
  ],
  controllers: [HealthController, AuthController, PlatformController, HospitalController, SearchController],
  providers: [
    Database, AuditService, AuthService, SessionGuard, PlatformService, HospitalService, SearchService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: CsrfGuard }
  ]
})
export class AppModule {}
