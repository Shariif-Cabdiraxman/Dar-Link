import { Body, Controller, Get, HttpCode, Injectable, Param, ParseUUIDPipe, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthRequest, requireSearch, SessionGuard } from './auth';
import { AuditService } from './audit';
import { Database } from './database';
import { failure } from './errors';
import { loadPatientRecord, toDateStr } from './records';
import { text } from './validation';

@Injectable()
export class SearchService {
  constructor(private readonly db: Database, private readonly audit: AuditService) {}

  async find(body: { fullName?: unknown; motherName?: unknown }) {
    const fullName = text(body.fullName, 'Patient’s full name', { min: 2, max: 200 })!;
    const motherName = text(body.motherName, 'Mother’s name', { min: 2, max: 200 })!;
    const nameTokens = fullName.split(/\s+/).filter(Boolean);
    if (nameTokens.length < 2) throw failure(400, 'VALIDATION_ERROR', 'Enter at least two of the patient’s names, spelled in full');
    const motherTokens = motherName.split(/\s+/).filter(Boolean);
    const rows = await this.db.patient.findMany({
      where: {
        AND: [
          ...nameTokens.map((t) => ({ fullName: { contains: t, mode: 'insensitive' as const } })),
          ...motherTokens.map((t) => ({ motherName: { contains: t, mode: 'insensitive' as const } }))
        ]
      },
      include: { registeredByHospital: { select: { name: true } } },
      orderBy: { fullName: 'asc' }, take: 25
    });
    return {
      rows: rows.map((r) => ({
        id: r.id, fullName: r.fullName, patientNumber: r.patientNumber, dateOfBirth: toDateStr(r.dateOfBirth),
        gender: r.gender, motherName: r.motherName, registeredBy: r.registeredByHospital.name
      }))
    };
  }

  async record(p: AuthRequest['principal'], id: string, req: AuthRequest, print = false) {
    const record = await loadPatientRecord(this.db, id);
    await this.audit.log(req, `${print ? 'Opened the printable record of' : 'Opened the record of'} patient ${record.patient.patientNumber}`, {
      actor: { id: p.id, name: p.name, type: 'SEARCH_ACCOUNT', hospitalId: null, searchAccountId: p.searchAccountId }
    });
    return {
      ...record,
      capabilities: {
        canEditDetails: false, canManageAlerts: false, canReadHistory: true, canStartVisit: false, canBookAppointment: false,
        canSeeAppointments: false, canPrescribe: false, canRecordTreatment: false, canOrderLab: false, canEnterLabResult: false,
        canUploadDocs: false, canEditDocs: false
      },
      editableAlertIds: [],
      readOnly: true
    };
  }
}

@Controller('search') @UseGuards(SessionGuard)
export class SearchController {
  constructor(private readonly service: SearchService) {}

  @Post('find') @HttpCode(200) @Throttle({ default: { limit: 30, ttl: 60000 } })
  async find(@Req() req: AuthRequest, @Body() body: { fullName?: unknown; motherName?: unknown }) {
    requireSearch(req);
    return this.service.find(body);
  }

  @Get('patients/:id') async patient(@Req() req: AuthRequest, @Param('id', new ParseUUIDPipe()) id: string) {
    const p = requireSearch(req);
    return this.service.record(p, id, req, false);
  }

  @Get('patients/:id/print') async print(@Req() req: AuthRequest, @Param('id', new ParseUUIDPipe()) id: string) {
    const p = requireSearch(req);
    return this.service.record(p, id, req, true);
  }
}
