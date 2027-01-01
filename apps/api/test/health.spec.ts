import { Test } from '@nestjs/testing';
import { HealthController } from '../src/health';
import { Database } from '../src/database';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
describe('health', () => {
  let app: INestApplication;
  const query = jest.fn();
  beforeAll(async () => {
    const mod = await Test.createTestingModule({ controllers: [HealthController], providers: [{ provide: Database, useValue: { $queryRaw: query } }] }).compile();
    app = mod.createNestApplication();
    await app.init();
  });
  afterAll(async () => { await app.close(); });
  it('reports API and database health', async () => {
    query.mockResolvedValueOnce([{ '?column?': 1 }]);
    await request(app.getHttpServer()).get('/health').expect(200).expect({ api: 'ok', database: 'ok' });
  });
  it('returns 503 when the database is down', async () => {
    query.mockRejectedValueOnce(new Error('offline'));
    await request(app.getHttpServer()).get('/health').expect(503);
  });
});
