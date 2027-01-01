import { Injectable } from '@nestjs/common';
import { Request } from 'express';
import { Database } from './database';

export type AuditActor = {
  id?: string | null;
  name: string;
  type?: string;
  hospitalId?: string | null;
  searchAccountId?: string | null;
};

@Injectable()
export class AuditService {
  constructor(private readonly db: Database) {}

  static ip(req: Request): string {
    const raw = (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() || req.ip || req.socket?.remoteAddress || 'unknown';
    return raw.replace(/^::ffff:/, '');
  }

  async log(req: Request, activity: string, opts: { actor?: AuditActor; fieldsChanged?: string | null; hospitalId?: string | null; searchAccountId?: string | null; entityType?: string | null; entityId?: string | null } = {}) {
    const p = (req as Request & { principal?: { id: string; name: string; isSystemAdmin?: boolean; hospitalId?: string | null; searchAccountId?: string | null } }).principal;
    const actor: AuditActor = opts.actor ?? {
      id: p?.id ?? null,
      name: p?.name ?? 'Unknown',
      type: p ? (p.hospitalId ? 'HOSPITAL_STAFF' : p.searchAccountId ? 'SEARCH_ACCOUNT' : 'SYSTEM_ADMIN') : 'UNKNOWN',
      hospitalId: p?.hospitalId ?? null,
      searchAccountId: p?.searchAccountId ?? null
    };
    await this.db.auditLog.create({
      data: {
        actorId: actor.id ?? null,
        actorName: actor.name,
        actorType: actor.type ?? 'UNKNOWN',
        hospitalId: opts.hospitalId !== undefined ? opts.hospitalId : actor.hospitalId ?? null,
        searchAccountId: opts.searchAccountId !== undefined ? opts.searchAccountId : actor.searchAccountId ?? null,
        activity,
        fieldsChanged: opts.fieldsChanged || null,
        ipAddress: AuditService.ip(req),
        entityType: opts.entityType ?? null,
        entityId: opts.entityId ?? null
      }
    });
  }
}
