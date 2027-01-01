import { Body, Controller, Get, Injectable, Param, ParseUUIDPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Plan, Prisma } from '@prisma/client';
import * as argon2 from 'argon2';
import { AuthRequest, requireSystem, SessionGuard } from './auth';
import { AuditService } from './audit';
import { Database } from './database';
import { failure } from './errors';
import { PLAN_LABELS, PLAN_LIMITS, standardRolePermissions } from './permissions';
import { bool, dateOnly, email, nullableText, oneOf, password, requiredEmail, text } from './validation';

const PLANS = ['TRIAL', 'BASIC', 'PREMIUM'] as const;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function prettyDate(d: Date | string | null | undefined) {
  if (!d) return null;
  const date = typeof d === 'string' ? new Date(d) : d;
  return `${String(date.getUTCDate()).padStart(2, '0')} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}
export function dateStr(d: Date) { return d.toISOString().slice(0, 10); }
function startOfMonth(d = new Date()) { return new Date(d.getFullYear(), d.getMonth(), 1); }
function startOfNextMonth(d = new Date()) { return new Date(d.getFullYear(), d.getMonth() + 1, 1); }
function daysFromNow(n: number) { const d = new Date(); d.setDate(d.getDate() + n); return d; }

export const ROLE_DESCRIPTIONS: Record<string, string> = {
  Doctor: 'Diagnoses and treats patients.',
  Nurse: 'Registers patients and records care given.',
  Staff: 'Reception and laboratory work.',
  'Hospital admin': 'Manages the hospital, its staff and its roles.'
};

type HospitalInput = { name?: unknown; code?: unknown; phone?: unknown; email?: unknown; city?: unknown; address?: unknown };
function hospitalFields(body: HospitalInput) {
  return {
    name: text(body.name, 'Name', { min: 2, max: 120 })!,
    code: text(body.code, 'Short code', { min: 2, max: 20 })!.toUpperCase(),
    phone: text(body.phone, 'Phone', { min: 3, max: 40 })!,
    email: nullableText(body.email, 'Email', { max: 254 }),
    city: text(body.city, 'City', { min: 2, max: 80 })!,
    address: nullableText(body.address, 'Address', { max: 200 })
  };
}

function validateHospitalEmail(value: unknown) {
  if (value === undefined || value === null || value === '') return undefined;
  return email(value, 'Email');
}

@Injectable()
export class PlatformService {
  constructor(private readonly db: Database, private readonly audit: AuditService) {}

  private async hospitalStats(hospitalId: string) {
    const [accounts, doctors, patients, visits, visitsThisMonth] = await Promise.all([
      this.db.user.count({ where: { hospitalId, active: true } }),
      this.db.user.count({ where: { hospitalId, active: true, role: { isDoctor: true } } }),
      this.db.patient.count({ where: { registeredByHospitalId: hospitalId } }),
      this.db.visit.count({ where: { hospitalId } }),
      this.db.visit.count({ where: { hospitalId, createdAt: { gte: startOfMonth(), lt: startOfNextMonth() } } })
    ]);
    return { accounts, doctors, patients, visits, visitsThisMonth };
  }

  async dashboard() {
    const today = new Date();
    const hospitals = await this.db.hospital.findMany({ orderBy: { name: 'asc' } });
    const hospitalIds = hospitals.map((h) => h.id);
    const [users, patients, visitsThisMonth] = await Promise.all([
      this.db.user.findMany({ where: { hospitalId: { not: null } }, include: { role: true, hospital: true } }),
      this.db.patient.count(),
      this.db.visit.groupBy({ by: ['hospitalId'], where: { createdAt: { gte: startOfMonth(today), lt: startOfNextMonth(today) } }, _count: { _all: true } })
    ]);
    const activeHospitals = hospitals.filter((h) => h.active && (!h.subscriptionEnds || dateStr(h.subscriptionEnds) >= dateStr(today)));
    const activeIds = new Set(activeHospitals.map((h) => h.id));
    const activeDoctors = users.filter((u) => u.active && u.role?.isDoctor && u.hospitalId && activeIds.has(u.hospitalId)).length;
    const needsAttention = hospitals.flatMap((h) => {
      if (!h.active) return [{ id: h.id, name: h.name, city: h.city, issue: 'Suspended', tone: 'danger' }];
      if (!h.subscriptionEnds) return [];
      const days = Math.ceil((h.subscriptionEnds.getTime() - new Date(dateStr(today)).getTime()) / 86400000);
      if (days < 0) return [{ id: h.id, name: h.name, city: h.city, issue: `Expired ${prettyDate(h.subscriptionEnds)}`, tone: 'danger' }];
      if (days <= 30) return [{ id: h.id, name: h.name, city: h.city, issue: `Expires ${prettyDate(h.subscriptionEnds)}`, tone: 'warning' }];
      return [];
    });
    const counts = new Map(visitsThisMonth.map((row) => [row.hospitalId, row._count._all]));
    const visitsByHospital = hospitals
      .map((h) => ({ id: h.id, name: h.name, city: h.city, visits: counts.get(h.id) ?? 0 }))
      .filter((row) => row.visits > 0)
      .sort((a, b) => b.visits - a.visits);
    return {
      stats: {
        activeHospitals: activeHospitals.length,
        doctors: activeDoctors,
        patients,
        visitsThisMonth: visitsThisMonth.reduce((sum, row) => sum + row._count._all, 0)
      },
      needsAttention,
      visitsByHospital
    };
  }

  async hospitals(search?: string) {
    const q = (search || '').trim();
    const where: Prisma.HospitalWhereInput = q
      ? { OR: [{ name: { contains: q, mode: 'insensitive' } }, { code: { contains: q, mode: 'insensitive' } }, { city: { contains: q, mode: 'insensitive' } }] }
      : {};
    const list = await this.db.hospital.findMany({ where, orderBy: { name: 'asc' } });
    const rows = await Promise.all(list.map(async (h) => {
      const stats = await this.hospitalStats(h.id);
      const expired = h.subscriptionEnds ? dateStr(h.subscriptionEnds) < dateStr(new Date()) : false;
      return {
        id: h.id, name: h.name, code: h.code, city: h.city, active: h.active, plan: h.plan,
        status: !h.active ? 'Suspended' : expired ? 'Expired' : 'Active',
        subscriptionEnds: h.subscriptionEnds ? dateStr(h.subscriptionEnds) : null,
        accounts: stats.accounts, patients: stats.patients, visits: stats.visits
      };
    }));
    return rows;
  }

  async createHospital(body: Record<string, unknown>, req: AuthRequest) {
    const fields = { ...hospitalFields(body), email: validateHospitalEmail(body.email) ?? null };
    const plan = oneOf(body.plan, 'Plan', PLANS);
    const subscriptionEnds = dateOnly(body.subscriptionEnds, 'Subscription ends', true);
    const active = bool(body.active, 'Access') ?? true;
    const adminName = text(body.adminName, 'Administrator name', { min: 2, max: 120 })!;
    const adminEmail = requiredEmail(body.adminEmail, 'Administrator email');
    const adminPassword = password(body.adminPassword, 'Temporary password');
    const existing = await this.db.hospital.findUnique({ where: { code: fields.code } });
    if (existing) throw failure(409, 'CONFLICT', 'That short code is already in use');
    const emailOwner = await this.db.user.findUnique({ where: { email: adminEmail } });
    if (emailOwner) throw failure(409, 'CONFLICT', 'That email is already in use');
    const passwordHash = await argon2.hash(adminPassword, { type: argon2.argon2id });
    const defaults = standardRolePermissions();
    const created = await this.db.$transaction(async (tx) => {
      const hospital = await tx.hospital.create({ data: { ...fields, email: fields.email ?? null, plan, subscriptionEnds: subscriptionEnds ?? null, active } });
      const roles: Record<string, string> = {};
      for (const [name, perms] of Object.entries(defaults)) {
        const role = await tx.role.create({ data: { hospitalId: hospital.id, name, description: ROLE_DESCRIPTIONS[name], isStandard: true, isDoctor: name === 'Doctor', permissions: perms } });
        roles[name] = role.id;
      }
      await tx.user.create({ data: { name: adminName, email: adminEmail, passwordHash, hospitalId: hospital.id, roleId: roles['Hospital admin'], active: true, mustChangePassword: true } });
      return hospital;
    });
    await this.audit.log(req, `Registered hospital ${created.name} (${created.code})`, { actor: { id: req.principal.id, name: req.principal.name, type: 'SYSTEM_ADMIN' }, hospitalId: created.id });
    return { id: created.id };
  }

  async hospital(id: string) {
    const h = await this.db.hospital.findUnique({ where: { id }, include: { users: { include: { role: true }, orderBy: { createdAt: 'asc' } } } });
    if (!h) throw failure(404, 'NOT_FOUND', 'Hospital not found');
    const stats = await this.hospitalStats(id);
    const expired = h.subscriptionEnds ? dateStr(h.subscriptionEnds) < dateStr(new Date()) : false;
    const admins = h.users.filter((u) => u.role?.name === 'Hospital admin');
    return {
      id: h.id, name: h.name, code: h.code, city: h.city, phone: h.phone, email: h.email, address: h.address,
      plan: h.plan, planLabel: PLAN_LABELS[h.plan], subscriptionEnds: h.subscriptionEnds ? dateStr(h.subscriptionEnds) : null,
      active: h.active, status: !h.active ? 'Suspended' : expired ? 'Expired' : 'Active',
      stats: { accounts: stats.accounts, doctors: stats.doctors, patients: stats.patients, visitsThisMonth: stats.visitsThisMonth },
      administrators: admins.map((u) => ({ id: u.id, name: u.name, email: u.email, lastSignInAt: u.lastSignInAt?.toISOString() ?? null }))
    };
  }

  async editHospital(id: string, body: Record<string, unknown>, req: AuthRequest) {
    const h = await this.db.hospital.findUnique({ where: { id } });
    if (!h) throw failure(404, 'NOT_FOUND', 'Hospital not found');
    const data: Prisma.HospitalUpdateInput = {};
    const changed: string[] = [];
    if (body.name !== undefined) { data.name = text(body.name, 'Name', { min: 2, max: 120 }); changed.push('Name'); }
    if (body.code !== undefined) { data.code = text(body.code, 'Short code', { min: 2, max: 20 })!.toUpperCase(); changed.push('Short code'); }
    if (body.phone !== undefined) { data.phone = text(body.phone, 'Phone', { min: 3, max: 40 }); changed.push('Phone'); }
    if (body.email !== undefined) { data.email = validateHospitalEmail(body.email) ?? null; changed.push('Email'); }
    if (body.city !== undefined) { data.city = text(body.city, 'City', { min: 2, max: 80 }); changed.push('City'); }
    if (body.address !== undefined) { data.address = nullableText(body.address, 'Address', { max: 200 }) ?? null; changed.push('Address'); }
    if (body.plan !== undefined) { data.plan = oneOf(body.plan, 'Plan', PLANS); changed.push('Plan'); }
    if (body.subscriptionEnds !== undefined) { const d = dateOnly(body.subscriptionEnds, 'Subscription ends', true); data.subscriptionEnds = d ?? null; changed.push('Subscription ends'); }
    if (body.active !== undefined) { const active = bool(body.active, 'Access'); data.active = active; changed.push('Access'); }
    if (!changed.length) throw failure(400, 'VALIDATION_ERROR', 'Provide at least one field');
    const updated = await this.db.$transaction(async (tx) => {
      const result = await tx.hospital.update({ where: { id }, data });
      if (data.active === false) await tx.session.updateMany({ where: { user: { hospitalId: id }, revokedAt: null }, data: { revokedAt: new Date() } });
      return result;
    });
    await this.audit.log(req, `Edited hospital ${updated.name} (${updated.code})`, { actor: { id: req.principal.id, name: req.principal.name, type: 'SYSTEM_ADMIN' }, hospitalId: id, fieldsChanged: changed.join(', ') });
    return { ok: true };
  }

  async setAdminPassword(hospitalId: string, userId: string, body: { password?: unknown }, req: AuthRequest) {
    const target = await this.db.user.findFirst({ where: { id: userId, hospitalId }, include: { role: true } });
    if (!target) throw failure(404, 'NOT_FOUND', 'Administrator not found');
    if (target.role?.name !== 'Hospital admin') throw failure(400, 'VALIDATION_ERROR', 'That account is not a hospital administrator');
    const pass = password(body.password, 'Temporary password');
    await this.db.$transaction(async (tx) => {
      await tx.user.update({ where: { id: target.id }, data: { passwordHash: await argon2.hash(pass, { type: argon2.argon2id }), mustChangePassword: true } });
      await tx.session.updateMany({ where: { userId: target.id, revokedAt: null }, data: { revokedAt: new Date() } });
    });
    await this.audit.log(req, `Set a temporary password for hospital administrator ${target.name}`, { actor: { id: req.principal.id, name: req.principal.name, type: 'SYSTEM_ADMIN' }, hospitalId, fieldsChanged: 'Password' });
    return { ok: true };
  }

  private searchAccountView(org: { id: string; name: string; country: string; phone: string; email: string | null; address: string | null; active: boolean; createdAt: Date }, users: { lastSignInAt: Date | null }[]) {
    const last = users.reduce<Date | null>((latest, u) => (!latest || (u.lastSignInAt && u.lastSignInAt > latest) ? u.lastSignInAt : latest), null);
    return { id: org.id, name: org.name, country: org.country, phone: org.phone, email: org.email, address: org.address, active: org.active, people: users.length, lastSignInAt: last?.toISOString() ?? null };
  }

  async searchAccounts() {
    const orgs = await this.db.searchAccount.findMany({ orderBy: { name: 'asc' }, include: { users: { select: { lastSignInAt: true } } } });
    return orgs.map((org) => this.searchAccountView(org, org.users));
  }

  async createSearchAccount(body: Record<string, unknown>, req: AuthRequest) {
    const name = text(body.name, 'Name', { min: 2, max: 120 })!;
    const country = text(body.country, 'Country', { min: 2, max: 80 })!;
    const phone = text(body.phone, 'Phone', { min: 3, max: 40 })!;
    const emailValue = validateHospitalEmail(body.email) ?? null;
    const address = nullableText(body.address, 'Address', { max: 200 }) ?? null;
    const active = bool(body.active, 'Access') ?? true;
    const personName = text(body.personName, 'Name', { min: 2, max: 120 })!;
    const personEmail = requiredEmail(body.personEmail, 'Email');
    const personPassword = password(body.personPassword, 'Temporary password');
    if (await this.db.user.findUnique({ where: { email: personEmail } })) throw failure(409, 'CONFLICT', 'That email is already in use');
    const passwordHash = await argon2.hash(personPassword, { type: argon2.argon2id });
    const created = await this.db.$transaction(async (tx) => {
      const org = await tx.searchAccount.create({ data: { name, country, phone, email: emailValue, address, active } });
      await tx.user.create({ data: { name: personName, email: personEmail, passwordHash, searchAccountId: org.id, active: true, mustChangePassword: true } });
      return org;
    });
    await this.audit.log(req, `Registered search account ${created.name}`, { actor: { id: req.principal.id, name: req.principal.name, type: 'SYSTEM_ADMIN' }, searchAccountId: created.id });
    return { id: created.id };
  }

  async searchAccount(id: string) {
    const org = await this.db.searchAccount.findUnique({ where: { id }, include: { users: { orderBy: { createdAt: 'asc' } } } });
    if (!org) throw failure(404, 'NOT_FOUND', 'Search account not found');
    return {
      id: org.id, name: org.name, country: org.country, phone: org.phone, email: org.email, address: org.address, active: org.active,
      people: org.users.map((u) => ({ id: u.id, name: u.name, email: u.email, active: u.active, lastSignInAt: u.lastSignInAt?.toISOString() ?? null, mustChangePassword: u.mustChangePassword }))
    };
  }

  async editSearchAccount(id: string, body: Record<string, unknown>, req: AuthRequest) {
    const org = await this.db.searchAccount.findUnique({ where: { id } });
    if (!org) throw failure(404, 'NOT_FOUND', 'Search account not found');
    const data: Prisma.SearchAccountUpdateInput = {};
    const changed: string[] = [];
    if (body.name !== undefined) { data.name = text(body.name, 'Name', { min: 2, max: 120 }); changed.push('Name'); }
    if (body.country !== undefined) { data.country = text(body.country, 'Country', { min: 2, max: 80 }); changed.push('Country'); }
    if (body.phone !== undefined) { data.phone = text(body.phone, 'Phone', { min: 3, max: 40 }); changed.push('Phone'); }
    if (body.email !== undefined) { data.email = validateHospitalEmail(body.email) ?? null; changed.push('Email'); }
    if (body.address !== undefined) { data.address = nullableText(body.address, 'Address', { max: 200 }) ?? null; changed.push('Address'); }
    if (body.active !== undefined) { data.active = bool(body.active, 'Access'); changed.push('Access'); }
    if (!changed.length) throw failure(400, 'VALIDATION_ERROR', 'Provide at least one field');
    await this.db.$transaction(async (tx) => {
      await tx.searchAccount.update({ where: { id }, data });
      if (data.active === false) await tx.session.updateMany({ where: { user: { searchAccountId: id }, revokedAt: null }, data: { revokedAt: new Date() } });
    });
    await this.audit.log(req, `Edited search account ${org.name}`, { actor: { id: req.principal.id, name: req.principal.name, type: 'SYSTEM_ADMIN' }, searchAccountId: id, fieldsChanged: changed.join(', ') });
    return { ok: true };
  }

  async addSearchPerson(orgId: string, body: Record<string, unknown>, req: AuthRequest) {
    const org = await this.db.searchAccount.findUnique({ where: { id: orgId } });
    if (!org) throw failure(404, 'NOT_FOUND', 'Search account not found');
    const name = text(body.name, 'Name', { min: 2, max: 120 })!;
    const personEmail = requiredEmail(body.email, 'Email');
    const tempPassword = password(body.password, 'Temporary password');
    if (await this.db.user.findUnique({ where: { email: personEmail } })) throw failure(409, 'CONFLICT', 'That email is already in use');
    const user = await this.db.user.create({ data: { name, email: personEmail, passwordHash: await argon2.hash(tempPassword, { type: argon2.argon2id }), searchAccountId: orgId, active: true, mustChangePassword: true } });
    await this.audit.log(req, `Added ${user.name} to search account ${org.name}`, { actor: { id: req.principal.id, name: req.principal.name, type: 'SYSTEM_ADMIN' }, searchAccountId: orgId });
    return { id: user.id };
  }

  async setSearchPersonPassword(orgId: string, userId: string, body: { password?: unknown }, req: AuthRequest) {
    const target = await this.db.user.findFirst({ where: { id: userId, searchAccountId: orgId }, include: { searchAccount: true } });
    if (!target) throw failure(404, 'NOT_FOUND', 'Person not found');
    const pass = password(body.password, 'Temporary password');
    await this.db.$transaction(async (tx) => {
      await tx.user.update({ where: { id: target.id }, data: { passwordHash: await argon2.hash(pass, { type: argon2.argon2id }), mustChangePassword: true } });
      await tx.session.updateMany({ where: { userId: target.id, revokedAt: null }, data: { revokedAt: new Date() } });
    });
    await this.audit.log(req, `Set a temporary password for ${target.name} (${target.searchAccount?.name})`, { actor: { id: req.principal.id, name: req.principal.name, type: 'SYSTEM_ADMIN' }, searchAccountId: orgId, fieldsChanged: 'Password' });
    return { ok: true };
  }

  async setSearchPersonActive(orgId: string, userId: string, body: { active?: unknown }, req: AuthRequest) {
    const target = await this.db.user.findFirst({ where: { id: userId, searchAccountId: orgId }, include: { searchAccount: true } });
    if (!target) throw failure(404, 'NOT_FOUND', 'Person not found');
    const active = bool(body.active, 'Active');
    await this.db.$transaction(async (tx) => {
      await tx.user.update({ where: { id: target.id }, data: { active } });
      if (!active) await tx.session.updateMany({ where: { userId: target.id, revokedAt: null }, data: { revokedAt: new Date() } });
    });
    await this.audit.log(req, `${active ? 'Activated' : 'Deactivated'} ${target.name} (${target.searchAccount?.name})`, { actor: { id: req.principal.id, name: req.principal.name, type: 'SYSTEM_ADMIN' }, searchAccountId: orgId });
    return { ok: true };
  }

  async activity() {
    const logs = await this.db.auditLog.findMany({ orderBy: { at: 'desc' }, take: 300, include: { hospital: { select: { name: true } }, searchAccount: { select: { name: true } } } });
    return logs.map((l) => ({
      id: l.id, at: l.at.toISOString(), actorName: l.actorName, actorType: l.actorType,
      organisation: l.hospital?.name ?? l.searchAccount?.name ?? 'DaryeelLink',
      activity: l.activity, fieldsChanged: l.fieldsChanged, ipAddress: l.ipAddress
    }));
  }

  limitForPlan(plan: Plan) { return PLAN_LIMITS[plan]; }
}

@Controller('admin') @UseGuards(SessionGuard)
export class PlatformController {
  constructor(private readonly service: PlatformService) {}

  @Get('dashboard') dashboard(@Req() req: AuthRequest) { requireSystem(req); return this.service.dashboard(); }

  @Get('hospitals') hospitals(@Req() req: AuthRequest, @Query('search') search?: string) { requireSystem(req); return this.service.hospitals(search); }

  @Post('hospitals') async createHospital(@Req() req: AuthRequest, @Body() body: Record<string, unknown>) { requireSystem(req); return this.service.createHospital(body, req); }

  @Get('hospitals/:id') hospital(@Req() req: AuthRequest, @Param('id', new ParseUUIDPipe()) id: string) { requireSystem(req); return this.service.hospital(id); }

  @Patch('hospitals/:id') async editHospital(@Req() req: AuthRequest, @Param('id', new ParseUUIDPipe()) id: string, @Body() body: Record<string, unknown>) { requireSystem(req); return this.service.editHospital(id, body, req); }

  @Post('hospitals/:id/admins/:userId/password') async setAdminPassword(@Req() req: AuthRequest, @Param('id', new ParseUUIDPipe()) id: string, @Param('userId', new ParseUUIDPipe()) userId: string, @Body() body: { password?: unknown }) {
    requireSystem(req); return this.service.setAdminPassword(id, userId, body, req);
  }

  @Get('search-accounts') searchAccounts(@Req() req: AuthRequest) { requireSystem(req); return this.service.searchAccounts(); }

  @Post('search-accounts') async createSearchAccount(@Req() req: AuthRequest, @Body() body: Record<string, unknown>) { requireSystem(req); return this.service.createSearchAccount(body, req); }

  @Get('search-accounts/:id') searchAccount(@Req() req: AuthRequest, @Param('id', new ParseUUIDPipe()) id: string) { requireSystem(req); return this.service.searchAccount(id); }

  @Patch('search-accounts/:id') async editSearchAccount(@Req() req: AuthRequest, @Param('id', new ParseUUIDPipe()) id: string, @Body() body: Record<string, unknown>) { requireSystem(req); return this.service.editSearchAccount(id, body, req); }

  @Post('search-accounts/:id/people') async addSearchPerson(@Req() req: AuthRequest, @Param('id', new ParseUUIDPipe()) id: string, @Body() body: Record<string, unknown>) { requireSystem(req); return this.service.addSearchPerson(id, body, req); }

  @Patch('search-accounts/:id/people/:userId') async setSearchPersonActive(@Req() req: AuthRequest, @Param('id', new ParseUUIDPipe()) id: string, @Param('userId', new ParseUUIDPipe()) userId: string, @Body() body: { active?: unknown }) {
    requireSystem(req); return this.service.setSearchPersonActive(id, userId, body, req);
  }

  @Post('search-accounts/:id/people/:userId/password') async setSearchPersonPassword(@Req() req: AuthRequest, @Param('id', new ParseUUIDPipe()) id: string, @Param('userId', new ParseUUIDPipe()) userId: string, @Body() body: { password?: unknown }) {
    requireSystem(req); return this.service.setSearchPersonPassword(id, userId, body, req);
  }

  @Get('activity') activity(@Req() req: AuthRequest) { requireSystem(req); return this.service.activity(); }
}
