import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { Database } from './database';
@Controller()
export class HealthController {
  constructor(private readonly db: Database) {}
  @Get('health')
  async health() {
    try {
      await this.db.$queryRaw`SELECT 1`;
      return { api: 'ok', database: 'ok' };
    } catch {
      throw new ServiceUnavailableException({ error: { code: 'DATABASE_UNAVAILABLE', message: 'Database unavailable' } });
    }
  }
}
