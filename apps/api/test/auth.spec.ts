import { Controller, Get, INestApplication, UseGuards } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { Role } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import * as argon2 from 'argon2';
import request from 'supertest';
import { AuthController, AuthService, CsrfGuard, RoleGuard, Roles, SessionGuard } from '../src/auth';
import { Database } from '../src/database';
import { configure } from '../src/configure';
@Controller()
class ProtectedTestController {
  @Get('admin') @UseGuards(SessionGuard, RoleGuard) @Roles(Role.SYSTEM_ADMIN)
  admin() { return { ok: true }; }
}
describe('authentication', () => {
  let app: INestApplication;
  const facility = { id: randomUUID(), active: true };
  const user = { id: randomUUID(), name: 'Test Doctor', email: 'doctor@example.test', role: Role.DOCTOR, facilityId: facility.id, facility, active: true, passwordHash: '' };
  const sessions = new Map<string, { id: string; userId: string; expiresAt: Date; revokedAt: Date | null }>();
  const db = {
    userAccount: { findUnique: jest.fn(async ({ where }: { where: { email: string } }) => where.email === user.email ? user : null) },
    session: {
      create: jest.fn(async ({ data }: { data: { userId: string; expiresAt: Date } }) => {
        const session = { ...data, id: randomUUID(), revokedAt: null };
        sessions.set(session.id, session);
        return session;
      }),
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) => {
        const session = sessions.get(where.id);
        return session ? { ...session, user } : null;
      }),
      update: jest.fn(async ({ where, data }: { where: { id: string }; data: { revokedAt: Date } }) => {
        const session = sessions.get(where.id)!;
        session.revokedAt = data.revokedAt;
        return session;
      })
    }
  };
  beforeAll(async () => {
    user.passwordHash = await argon2.hash('correct-password', { type: argon2.argon2id });
    const module = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: 'test-secret-at-least-32-characters-long' })],
      controllers: [AuthController, ProtectedTestController],
      providers: [{ provide: Database, useValue: db }, AuthService, SessionGuard, RoleGuard, CsrfGuard]
    }).compile();
    app = module.createNestApplication();
    configure(app);
    await app.init();
  });
  beforeEach(() => { sessions.clear(); user.active = true; facility.active = true; });
  afterAll(async () => { await app.close(); });
  async function signIn(agent: ReturnType<typeof request.agent>, password = 'correct-password') {
    const csrf = await agent.get('/auth/csrf').expect(200);
    return agent.post('/auth/login').set('X-CSRF-Token', csrf.body.token).send({ email: user.email, password });
  }
  it('accepts the right password and exposes the current account', async () => {
    const agent = request.agent(app.getHttpServer());
    const login = await signIn(agent);
    expect(login.status).toBe(200);
    expect(login.body.role).toBe(Role.DOCTOR);
    expect(login.headers['set-cookie'][0]).toContain('HttpOnly');
    await agent.get('/auth/me').expect(200);
  });
  it('rejects the wrong password', async () => {
    const agent = request.agent(app.getHttpServer());
    const login = await signIn(agent, 'wrong-password');
    expect(login.status).toBe(401);
    await agent.get('/auth/me').expect(401);
  });
  it('revokes the session at sign out', async () => {
    const agent = request.agent(app.getHttpServer());
    const login = await signIn(agent);
    const cookie = login.headers['set-cookie'][0].split(';')[0];
    const csrf = await agent.get('/auth/csrf').expect(200);
    await agent.post('/auth/logout').set('X-CSRF-Token', csrf.body.token).expect(204);
    await agent.get('/auth/me').expect(401);
    await request(app.getHttpServer()).get('/auth/me').set('Cookie', cookie).expect(401);
  });
  it('denies the wrong role', async () => {
    const agent = request.agent(app.getHttpServer());
    await signIn(agent);
    await agent.get('/admin').expect(403);
  });
  it('rejects missing CSRF and immediately blocks deactivated accounts and facilities', async () => {
    const agent = request.agent(app.getHttpServer());
    await agent.post('/auth/login').send({ email: user.email, password: 'correct-password' }).expect(403);
    await signIn(agent);
    user.active = false;
    await agent.get('/auth/me').expect(401);
    user.active = true;
    facility.active = false;
    await agent.get('/auth/me').expect(401);
  });
});
