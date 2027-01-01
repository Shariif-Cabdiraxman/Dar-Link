import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Role } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AuthService, CsrfGuard, RoleGuard, SessionGuard } from '../src/auth';
import { configure } from '../src/configure';
import { Database } from '../src/database';
import { FacilitiesController, ManagementService, UsersController } from '../src/management';
describe('facility isolation', () => {
  let app: INestApplication;
  const facilityA = randomUUID(), facilityB = randomUUID();
  const users = [
    { id: randomUUID(), name: 'A Doctor', email: 'a@example.test', role: Role.DOCTOR, active: true, facilityId: facilityA },
    { id: randomUUID(), name: 'B Doctor', email: 'b@example.test', role: Role.DOCTOR, active: true, facilityId: facilityB }
  ];
  const principals: Record<string, { id: string; name: string; email: string; role: Role; facilityId: string | null }> = {
    'admin-a': { id: randomUUID(), name: 'Admin A', email: 'admin-a@example.test', role: Role.FACILITY_ADMIN, facilityId: facilityA },
    'admin-b': { id: randomUUID(), name: 'Admin B', email: 'admin-b@example.test', role: Role.FACILITY_ADMIN, facilityId: facilityB },
    system: { id: randomUUID(), name: 'System', email: 'system@example.test', role: Role.SYSTEM_ADMIN, facilityId: null }
  };
  const db = {
    userAccount: {
      findMany: jest.fn(async ({ where }: { where: { facilityId: string } }) => users.filter(user => user.facilityId === where.facilityId)),
      findFirst: jest.fn(async ({ where }: { where: { id: string; facilityId: string } }) => users.find(user => user.id === where.id && user.facilityId === where.facilityId) || null)
    }
  };
  Object.assign(db, { $transaction: async (fn: (tx: typeof db) => Promise<unknown>) => fn(db) });
  const auth = { authenticate: jest.fn(async (token: string) => ({ principal: principals[token], sessionId: randomUUID() })) };
  const csrf = 'a'.repeat(43);
  function as(token: string) { return 'dl_session=' + token + '; dl_csrf=' + csrf; }
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [FacilitiesController, UsersController],
      providers: [{ provide: Database, useValue: db }, { provide: AuthService, useValue: auth }, ManagementService, SessionGuard, RoleGuard, CsrfGuard]
    }).compile();
    app = module.createNestApplication();
    configure(app);
    await app.init();
  });
  afterAll(async () => { await app.close(); });
  it('lists only the administrator’s facility users', async () => {
    const response = await request(app.getHttpServer()).get('/users').set('Cookie', as('admin-a')).expect(200);
    expect(response.body).toEqual([users[0]]);
  });
  it('cannot edit another facility’s user', async () => {
    await request(app.getHttpServer()).patch('/users/' + users[1].id).set('Cookie', as('admin-a')).set('X-CSRF-Token', csrf).send({ active: false }).expect(404);
    expect(users[1].active).toBe(true);
  });
  it('rejects system roles and supplied facility IDs', async () => {
    await request(app.getHttpServer()).post('/users').set('Cookie', as('admin-a')).set('X-CSRF-Token', csrf)
      .send({ name: 'New User', email: 'new@example.test', password: 'long-password-123', role: 'SYSTEM_ADMIN' }).expect(400);
    await request(app.getHttpServer()).post('/users').set('Cookie', as('admin-a')).set('X-CSRF-Token', csrf)
      .send({ name: 'New User', email: 'new@example.test', password: 'long-password-123', role: 'DOCTOR', facilityId: facilityB }).expect(400);
  });
  it('restricts facility management to system administrators', async () => {
    await request(app.getHttpServer()).get('/facilities').set('Cookie', as('admin-a')).expect(403);
    await request(app.getHttpServer()).get('/users').set('Cookie', as('system')).expect(403);
  });
});
