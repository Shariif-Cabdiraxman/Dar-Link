import { Body, CanActivate, Controller, ExecutionContext, Get, HttpCode, Injectable, Post, Req, Res, UseGuards } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Throttle } from '@nestjs/throttler';
import { Request, Response, CookieOptions } from 'express';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import * as argon2 from 'argon2';
import { Database } from './database';
import { failure } from './errors';
import { AuditService } from './audit';
import { password as validatePassword, requiredEmail, text } from './validation';

export const sessionCookie = 'dl_session';
export const csrfCookie = 'dl_csrf';
export const cookieOptions: CookieOptions = { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', path: '/' };
const IDLE_MS = 2 * 60 * 60 * 1000;
const ABSOLUTE_MS = 8 * 60 * 60 * 1000;

export type Principal = {
  id: string;
  name: string;
  email: string;
  isSystemAdmin: boolean;
  hospitalId: string | null;
  hospitalName: string | null;
  hospitalCode: string | null;
  roleId: string | null;
  roleName: string | null;
  roleIsDoctor: boolean;
  permissions: string[];
  searchAccountId: string | null;
  searchAccountName: string | null;
  mustChangePassword: boolean;
};

export type AuthRequest = Request & { principal: Principal; sessionId: string };
type UserWithRelations = {
  id: string;
  name: string;
  email: string;
  isSystemAdmin: boolean;
  mustChangePassword: boolean;
  hospitalId: string | null;
  roleId: string | null;
  searchAccountId: string | null;
  hospital: { name: string; code: string; active: boolean; subscriptionEnds: Date | null } | null;
  role: { name: string; isDoctor: boolean; permissions: string[] } | null;
  searchAccount: { name: string; active: boolean } | null;
};

export function principalOf(user: UserWithRelations): Principal {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    isSystemAdmin: user.isSystemAdmin,
    hospitalId: user.hospitalId,
    hospitalName: user.hospital?.name ?? null,
    hospitalCode: user.hospital?.code ?? null,
    roleId: user.roleId,
    roleName: user.role?.name ?? null,
    roleIsDoctor: user.role?.isDoctor ?? false,
    permissions: user.isSystemAdmin || user.searchAccountId ? [] : user.role?.permissions ?? [],
    searchAccountId: user.searchAccountId,
    searchAccountName: user.searchAccount?.name ?? null,
    mustChangePassword: user.mustChangePassword
  };
}

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

@Injectable()
export class AuthService {
  private readonly dummyHash = argon2.hash(randomBytes(32), { type: argon2.argon2id });
  constructor(private readonly db: Database, private readonly jwt: JwtService, private readonly audit: AuditService) {}

  private async logFailed(req: Request, email: string) {
    await this.audit.log(req, `Failed sign-in attempt for ${email}`, { actor: { id: null, name: email || 'Unknown', type: 'UNKNOWN', hospitalId: null, searchAccountId: null } });
  }

  async login(dto: { email?: unknown; password?: unknown }, req: Request, res: Response) {
    let email = '';
    try {
      email = requiredEmail(dto.email);
      const pass = typeof dto.password === 'string' && dto.password.length > 0 ? dto.password : '';
      const user = await this.db.user.findUnique({
        where: { email },
        include: { hospital: true, role: true, searchAccount: true }
      });
      const valid = await argon2.verify(user?.passwordHash || (await this.dummyHash), pass);
      const expired = user?.hospital?.subscriptionEnds ? user.hospital.subscriptionEnds.toISOString().slice(0, 10) < todayUtc() : false;
      if (!valid || !user || !user.active || (user.hospitalId && (!user.hospital?.active || expired)) || (user.searchAccountId && !user.searchAccount?.active)) {
        await this.logFailed(req, email);
        throw failure(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
      }
      const now = new Date();
      const session = await this.db.session.create({ data: { userId: user.id, expiresAt: new Date(now.getTime() + ABSOLUTE_MS), lastSeenAt: now } });
      await this.db.user.update({ where: { id: user.id }, data: { lastSignInAt: now } });
      const token = await this.jwt.signAsync({ sub: user.id, sid: session.id }, { expiresIn: '8h' });
      res.cookie(sessionCookie, token, { ...cookieOptions, maxAge: ABSOLUTE_MS });
      res.setHeader('Cache-Control', 'no-store');
      await this.audit.log(req, 'Signed in', {
        actor: {
          id: user.id, name: user.name, type: user.hospitalId ? 'HOSPITAL_STAFF' : user.searchAccountId ? 'SEARCH_ACCOUNT' : 'SYSTEM_ADMIN',
          hospitalId: user.hospitalId, searchAccountId: user.searchAccountId
        }
      });
      return principalOf(user as UserWithRelations);
    } catch (error) {
      if (!(error instanceof Error && 'getStatus' in error)) await this.logFailed(req, email);
      throw error;
    }
  }

  async authenticate(token: string) {
    let payload: { sub: string; sid: string };
    try { payload = await this.jwt.verifyAsync(token); } catch { throw failure(401, 'UNAUTHENTICATED', 'Sign in required'); }
    if (!payload.sub || !payload.sid || !/^[0-9a-f-]{36}$/i.test(payload.sid)) throw failure(401, 'UNAUTHENTICATED', 'Sign in required');
    const session = await this.db.session.findUnique({ where: { id: payload.sid }, include: { user: { include: { hospital: true, role: true, searchAccount: true } } } });
    const now = new Date();
    if (!session || session.userId !== payload.sub || session.revokedAt || session.expiresAt <= now || now.getTime() - session.lastSeenAt.getTime() > IDLE_MS) throw failure(401, 'UNAUTHENTICATED', 'Sign in required');
    const user = session.user;
    if (!user.active) throw failure(401, 'UNAUTHENTICATED', 'Sign in required');
    if (user.hospitalId) {
      const expired = user.hospital?.subscriptionEnds ? user.hospital.subscriptionEnds.toISOString().slice(0, 10) < todayUtc() : false;
      if (!user.hospital?.active || expired || !user.role) throw failure(401, 'UNAUTHENTICATED', 'Sign in required');
    }
    if (user.searchAccountId && !user.searchAccount?.active) throw failure(401, 'UNAUTHENTICATED', 'Sign in required');
    await this.db.session.update({ where: { id: session.id }, data: { lastSeenAt: now } });
    return { principal: principalOf(user as UserWithRelations), sessionId: session.id };
  }

  async logout(id: string) { await this.db.session.update({ where: { id }, data: { revokedAt: new Date() } }); }

  async changePassword(principal: Principal, sessionId: string, body: { currentPassword?: unknown; newPassword?: unknown; repeatPassword?: unknown }) {
    const current = typeof body.currentPassword === 'string' ? body.currentPassword : '';
    const next = validatePassword(body.newPassword, 'New password');
    if (body.repeatPassword !== undefined && body.repeatPassword !== next) throw failure(400, 'VALIDATION_ERROR', 'The new passwords do not match');
    const user = await this.db.user.findUnique({ where: { id: principal.id } });
    if (!user || !(await argon2.verify(user.passwordHash, current))) throw failure(400, 'INVALID_PASSWORD', 'Current password is not correct');
    if (current === next) throw failure(400, 'VALIDATION_ERROR', 'Choose a password that is different from the current one');
    await this.db.user.update({ where: { id: user.id }, data: { passwordHash: await argon2.hash(next, { type: argon2.argon2id }), mustChangePassword: false } });
    await this.db.session.updateMany({ where: { userId: user.id, id: { not: sessionId }, revokedAt: null }, data: { revokedAt: new Date() } });
    return { ok: true };
  }
}

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}
  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<AuthRequest>();
    const token = req.cookies?.[sessionCookie];
    if (typeof token !== 'string') throw failure(401, 'UNAUTHENTICATED', 'Sign in required');
    Object.assign(req, await this.auth.authenticate(token));
    return true;
  }
}

@Injectable()
export class CsrfGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<Request>();
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase())) return true;
    const cookie = req.cookies?.[csrfCookie];
    const header = req.get('X-CSRF-Token');
    if (typeof cookie !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(cookie) || !header || !/^[A-Za-z0-9_-]{43}$/.test(header) || cookie.length !== header.length || !timingSafeEqual(Buffer.from(cookie), Buffer.from(header))) throw failure(403, 'CSRF_INVALID', 'Invalid CSRF token');
    return true;
  }
}

export function requireSystem(req: AuthRequest): Principal {
  if (!req.principal.isSystemAdmin) throw failure(403, 'FORBIDDEN', 'Access denied');
  return req.principal;
}

export function requireHospital(req: AuthRequest, permission?: string): Principal {
  const p = req.principal;
  if (p.isSystemAdmin || !p.hospitalId || p.searchAccountId) throw failure(403, 'FORBIDDEN', 'Access denied');
  if (permission && !p.permissions.includes(permission)) throw failure(403, 'FORBIDDEN', 'You do not have permission to do that');
  return p;
}

export function requireSearch(req: AuthRequest): Principal {
  const p = req.principal;
  if (p.isSystemAdmin || !p.searchAccountId || p.hospitalId) throw failure(403, 'FORBIDDEN', 'Access denied');
  return p;
}

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Get('csrf')
  csrf(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const existing = req.cookies?.[csrfCookie];
    const token = typeof existing === 'string' && /^[A-Za-z0-9_-]{43}$/.test(existing) ? existing : randomBytes(32).toString('base64url');
    res.cookie(csrfCookie, token, { ...cookieOptions, maxAge: ABSOLUTE_MS });
    res.setHeader('Cache-Control', 'no-store');
    return { token };
  }

  /**
   * Demo sign-in list shown on the sign-in page: one click fills the email and password and signs in.
   * Set DEMO_LOGIN=false (or NODE_ENV=production without DEMO_LOGIN=true) to switch this off.
   */
  @Get('demo-accounts')
  demoAccounts() {
    const enabled = process.env.DEMO_LOGIN === 'true' || (process.env.DEMO_LOGIN !== 'false' && process.env.NODE_ENV !== 'production');
    if (!enabled) return { enabled: false, groups: [] };
    const demoPassword = 'Demo1234';
    const adminEmail = (process.env.SEED_ADMIN_EMAIL || '').trim().toLowerCase();
    const adminPassword = process.env.SEED_ADMIN_PASSWORD || '';
    const account = (name: string, role: string, email: string, password = demoPassword) => ({ name, role, email, password });
    const groups = [
      {
        label: 'DaryeelLink platform',
        subtitle: 'Central administration · no clinical data',
        accounts: adminEmail && adminPassword ? [account('System Admin', 'System admin', adminEmail, adminPassword)] : []
      },
      {
        label: 'Testing Hospital',
        subtitle: 'Mogadishu · Premium plan',
        accounts: [
          account('Dr. Abdirahman Yusuf', 'Doctor · General medicine', 'doctor@testing-hospital.test'),
          account('Dr. Sahra Ismail', 'Doctor · Paediatrics', 'doctor2@testing-hospital.test'),
          account('Dr. Mahad Farah', 'Doctor · Internal medicine', 'doctor3@testing-hospital.test'),
          account('Hodan Warsame', 'Hospital admin', 'admin@testing-hospital.test'),
          account('Khalid Nur', 'Nurse · Ward nurse', 'nurse@testing-hospital.test'),
          account('Ayaan Jama', 'Staff · Receptionist', 'staff@testing-hospital.test'),
          account('Ifrah Abdi', 'Staff · Lab technician', 'lab@testing-hospital.test')
        ]
      },
      {
        label: 'Second Testing Hospital',
        subtitle: 'Hargeisa · Trial plan',
        accounts: [
          account('Dr. Fadumo Hassan', 'Doctor · General medicine', 'doctor@second-testing.test'),
          account('Maryan Ahmed', 'Nurse · Ward nurse', 'nurse@second-testing.test'),
          account('Abdikarim Ali', 'Hospital admin', 'admin@second-testing.test')
        ]
      },
      {
        label: 'Testing Embassy',
        subtitle: 'Search account · read-only',
        accounts: [account('Leyla Osman', 'Search account', 'user@testing-embassy.test')]
      }
    ];
    return { enabled: true, groups };
  }

  @Post('login') @HttpCode(200) @Throttle({ default: { limit: 20, ttl: 60000 } })
  async login(@Body() dto: { email?: unknown; password?: unknown }, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.auth.login(dto, req, res);
  }

  @Get('me') @UseGuards(SessionGuard)
  me(@Req() req: AuthRequest) { return req.principal; }

  @Post('logout') @HttpCode(204) @UseGuards(SessionGuard)
  async logout(@Req() req: AuthRequest, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(req.sessionId);
    res.clearCookie(sessionCookie, cookieOptions);
    res.clearCookie(csrfCookie, cookieOptions);
  }

  @Post('change-password') @HttpCode(200) @UseGuards(SessionGuard)
  async changePassword(@Req() req: AuthRequest, @Body() body: { currentPassword?: unknown; newPassword?: unknown; repeatPassword?: unknown }) {
    return this.auth.changePassword(req.principal, req.sessionId, body);
  }
}

export const CSRF_GUARD = { provide: APP_GUARD, useClass: CsrfGuard };
