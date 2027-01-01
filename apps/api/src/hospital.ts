import { Body, Controller, Get, Injectable, Param, ParseUUIDPipe, Patch, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { AppointmentStatus, Plan, Prisma, VisitType } from '@prisma/client';
import * as argon2 from 'argon2';
import { Response } from 'express';
import { AuthRequest, Principal, requireHospital, SessionGuard } from './auth';
import { AuditService } from './audit';
import { Database } from './database';
import { failure } from './errors';
import { ALL_PERMISSION_KEYS, expandPermissions, PLAN_LABELS, PLAN_LIMITS } from './permissions';
import { ALERT_TYPE_LABELS, BLOOD_GROUPS, loadPatientRecord, prettyDate, toDateStr, TREATMENT_TYPE_LABELS, VISIT_TYPE_LABELS } from './records';
import { bool, dateOnly, dateTime, email, nullableText, num, oneOf, password, requiredEmail, text } from './validation';

const VISIT_TYPES = ['OUTPATIENT', 'EMERGENCY', 'INPATIENT', 'FOLLOW_UP'] as const;
const GENDERS = ['MALE', 'FEMALE'] as const;
const ALERT_TYPES = ['ALLERGY', 'CONDITION'] as const;
const TREATMENT_TYPES = ['MEDICINE', 'INJECTION', 'BANDAGE', 'VACCINE', 'SURGERY'] as const;
const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

function localDayBounds(raw?: string) {
  let y: number, m: number, d: number;
  if (raw && /^\d{4}-\d{2}-\d{2}$/.test(raw)) { [y, m, d] = raw.split('-').map(Number); }
  else { const now = new Date(); y = now.getFullYear(); m = now.getMonth() + 1; d = now.getDate(); }
  const start = new Date(y, m - 1, d, 0, 0, 0, 0);
  const end = new Date(y, m - 1, d + 1, 0, 0, 0, 0);
  const label = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return { start, end, label };
}

function checkedPermissions(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const keys: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string' || !ALL_PERMISSION_KEYS.includes(item)) throw failure(400, 'VALIDATION_ERROR', 'Unknown permission');
    keys.push(item);
  }
  return expandPermissions(keys);
}

function splitLines(value: unknown): string[] {
  if (typeof value !== 'string') return [];
  return value.split(/\r?\n|;/).map((s) => s.trim()).filter(Boolean);
}

function roleLabel(count: number) { return count === 1 ? '1 active account' : `${count} active accounts`; }

function parseOptionalNumber(body: Record<string, unknown>, key: string, min: number, max: number, integer = false): number | null | undefined {
  if (!(key in body)) return undefined;
  return num(body[key], key, { optional: true, min, max, integer }) ?? null;
}

@Injectable()
export class HospitalService {
  constructor(private readonly db: Database, private readonly audit: AuditService) {}

  // ---------------------------------------------------------------- dashboard
  async dashboard(p: Principal) {
    const today = new Date();
    const { start, end } = localDayBounds();
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
    const nextMonth = new Date(today.getFullYear(), today.getMonth() + 1, 1);
    const visitDoctorFilter: Prisma.VisitWhereInput = p.roleIsDoctor ? { OR: [{ doctorId: p.id }, { doctorId: null }] } : {};
    const appointmentDoctorFilter: Prisma.AppointmentWhereInput = p.roleIsDoctor ? { doctorId: p.id } : {};
    const [openVisits, expected, ourPatients, activeDoctors, visitsToday] = await Promise.all([
      this.db.visit.findMany({
        where: { hospitalId: p.hospitalId!, status: 'OPEN', ...visitDoctorFilter },
        include: { patient: { select: { id: true, fullName: true } } },
        orderBy: { createdAt: 'asc' }
      }),
      this.db.appointment.findMany({
        where: { hospitalId: p.hospitalId!, status: 'SCHEDULED', scheduledAt: { gte: start, lt: end }, ...appointmentDoctorFilter },
        include: { patient: { select: { id: true, fullName: true } } },
        orderBy: { scheduledAt: 'asc' }
      }),
      this.db.patient.count({ where: { OR: [{ registeredByHospitalId: p.hospitalId! }, { visits: { some: { hospitalId: p.hospitalId! } } }] } }),
      this.db.user.count({ where: { hospitalId: p.hospitalId!, active: true, role: { isDoctor: true } } }),
      this.db.visit.count({ where: { hospitalId: p.hospitalId!, createdAt: { gte: start, lt: end } } })
    ]);
    const doctorIds = new Set<string>();
    for (const v of openVisits) if (v.doctorId) doctorIds.add(v.doctorId);
    for (const a of expected) doctorIds.add(a.doctorId);
    const doctors = await this.db.user.findMany({ where: { id: { in: [...doctorIds] } }, select: { id: true, name: true } });
    const doctorName = new Map(doctors.map((d) => [d.id, d.name]));
    const openCount = await this.db.visit.count({ where: { hospitalId: p.hospitalId!, status: 'OPEN', ...visitDoctorFilter } });
    void monthStart; void nextMonth;
    return {
      date: today.toISOString(),
      stats: { openVisits: openCount, visitsToday, ourPatients, activeDoctors },
      openVisits: openVisits.map((v) => ({
        id: v.id, patientId: v.patient.id, patientName: v.patient.fullName, arrivedAt: v.createdAt.toISOString(),
        type: v.type, typeLabel: VISIT_TYPE_LABELS[v.type], reason: v.reason, doctorId: v.doctorId,
        doctorName: v.doctorId ? doctorName.get(v.doctorId) ?? 'Doctor' : null
      })),
      expectedAppointments: expected.map((a) => ({
        id: a.id, time: a.scheduledAt.toISOString(), patientId: a.patient.id, patientName: a.patient.fullName,
        reason: a.reason, doctorName: doctorName.get(a.doctorId) ?? 'Doctor'
      }))
    };
  }

  // ---------------------------------------------------------------- patients
  async searchPatients(p: Principal, fullName?: string, motherName?: string) {
    const name = (fullName || '').trim();
    const mother = (motherName || '').trim();
    if (mother) {
      const nameTokens = name.split(/\s+/).filter(Boolean);
      if (nameTokens.length < 2) throw failure(400, 'VALIDATION_ERROR', 'Enter at least two of the patient’s names, spelled in full');
      const motherTokens = mother.split(/\s+/).filter(Boolean);
      const where: Prisma.PatientWhereInput = {
        AND: [
          ...nameTokens.map((t) => ({ fullName: { contains: t, mode: 'insensitive' as const } })),
          ...motherTokens.map((t) => ({ motherName: { contains: t, mode: 'insensitive' as const } }))
        ]
      };
      const rows = await this.db.patient.findMany({
        where, include: { registeredByHospital: { select: { name: true } }, visits: { select: { createdAt: true }, orderBy: { createdAt: 'desc' }, take: 1 } },
        orderBy: { fullName: 'asc' }, take: 100
      });
      return { mode: 'cross-hospital', rows: rows.map((r) => this.patientRow(r)) };
    }
    const where: Prisma.PatientWhereInput = {
      AND: [
        { OR: [{ registeredByHospitalId: p.hospitalId! }, { visits: { some: { hospitalId: p.hospitalId! } } }] },
        name ? {
          OR: [
            { fullName: { contains: name, mode: 'insensitive' } },
            { phone: { contains: name } },
            { nationalId: { contains: name, mode: 'insensitive' } },
            { patientNumber: { contains: name, mode: 'insensitive' } }
          ]
        } : {}
      ]
    };
    const rows = await this.db.patient.findMany({
      where, include: { registeredByHospital: { select: { name: true } }, visits: { select: { createdAt: true }, orderBy: { createdAt: 'desc' }, take: 1 } },
      orderBy: { fullName: 'asc' }, take: 100
    });
    return { mode: 'own', rows: rows.map((r) => this.patientRow(r)) };
  }

  private patientRow(r: { id: string; patientNumber: string; fullName: string; dateOfBirth: Date; gender: string; phone: string | null; registeredByHospital: { name: string }; visits: { createdAt: Date }[] }) {
    return {
      id: r.id, patientNumber: r.patientNumber, fullName: r.fullName, dateOfBirth: toDateStr(r.dateOfBirth), gender: r.gender,
      phone: r.phone, registeredBy: r.registeredByHospital.name, lastVisit: r.visits[0]?.createdAt.toISOString() ?? null
    };
  }

  private async duplicateCandidates(client: Database | Prisma.TransactionClient, data: { fullName: string; motherName: string; dateOfBirth: Date; nationalId?: string | null }) {
    const or: Prisma.PatientWhereInput[] = [
      { fullName: { equals: data.fullName, mode: 'insensitive' } },
      { dateOfBirth: data.dateOfBirth, motherName: { equals: data.motherName, mode: 'insensitive' } }
    ];
    if (data.nationalId) or.push({ nationalId: data.nationalId });
    const rows = await client.patient.findMany({ where: { OR: or }, include: { registeredByHospital: { select: { name: true } } }, take: 10, orderBy: { fullName: 'asc' } });
    return rows.map((r) => ({
      id: r.id, fullName: r.fullName, patientNumber: r.patientNumber, dateOfBirth: toDateStr(r.dateOfBirth), gender: r.gender,
      motherName: r.motherName, registeredBy: r.registeredByHospital.name
    }));
  }

  async checkDuplicates(body: Record<string, unknown>) {
    const fullName = text(body.fullName, 'Full name', { min: 2, max: 160 })!;
    const motherName = text(body.motherName, 'Mother’s full name', { min: 2, max: 160 })!;
    const dateOfBirth = dateOnly(body.dateOfBirth, 'Date of birth') as Date;
    const nationalId = nullableText(body.nationalId, 'National ID or passport', { max: 60 }) ?? null;
    return { candidates: await this.duplicateCandidates(this.db, { fullName, motherName, dateOfBirth, nationalId }) };
  }

  async createPatient(p: Principal, body: Record<string, unknown>, req: AuthRequest) {
    const fullName = text(body.fullName, 'Full name', { min: 2, max: 160 })!;
    const motherName = text(body.motherName, 'Mother’s full name', { min: 2, max: 160 })!;
    const dateOfBirth = dateOnly(body.dateOfBirth, 'Date of birth') as Date;
    if (dateOfBirth.getTime() > Date.now()) throw failure(400, 'VALIDATION_ERROR', 'Date of birth cannot be in the future');
    const gender = oneOf(body.gender, 'Gender', GENDERS);
    let bloodGroup: string | null = null;
    if (body.bloodGroup !== undefined && body.bloodGroup !== null && body.bloodGroup !== '') bloodGroup = oneOf(body.bloodGroup, 'Blood group', BLOOD_GROUPS as unknown as readonly string[]);
    const nationalId = nullableText(body.nationalId, 'National ID or passport', { max: 60 }) ?? null;
    const phone = nullableText(body.phone, 'Phone', { max: 40 }) ?? null;
    const city = nullableText(body.city, 'City', { max: 80 }) ?? null;
    const address = nullableText(body.address, 'Address', { max: 200 }) ?? null;
    const emergencyContactName = nullableText(body.emergencyContactName, 'Emergency contact name', { max: 120 }) ?? null;
    const emergencyContactPhone = nullableText(body.emergencyContactPhone, 'Emergency contact phone', { max: 40 }) ?? null;
    const allergiesText = typeof body.allergies === 'string' ? body.allergies : '';
    const conditionsText = typeof body.conditions === 'string' ? body.conditions : '';
    const ignoreDuplicates = body.ignoreDuplicates === true;

    const candidates = await this.duplicateCandidates(this.db, { fullName, motherName, dateOfBirth, nationalId });
    if (candidates.length && !ignoreDuplicates) throw failure(409, 'DUPLICATE_WARNING', 'A similar patient may already be registered. Check the list before continuing.', { candidates });
    if (nationalId) {
      const owner = await this.db.patient.findUnique({ where: { nationalId } });
      if (owner) throw failure(409, 'CONFLICT', 'That national ID or passport is already registered');
    }
    let patientNumber = '';
    for (let attempt = 0; attempt < 20; attempt++) {
      const candidate = `DL-${String(Math.floor(10000000 + Math.random() * 90000000))}`;
      if (!(await this.db.patient.findUnique({ where: { patientNumber: candidate } }))) { patientNumber = candidate; break; }
    }
    if (!patientNumber) throw failure(500, 'INTERNAL_ERROR', 'Could not create a patient number');
    const created = await this.db.$transaction(async (tx) => {
      const patient = await tx.patient.create({
        data: { patientNumber, fullName, motherName, dateOfBirth, gender, bloodGroup, nationalId, phone, city, address, emergencyContactName, emergencyContactPhone, registeredByHospitalId: p.hospitalId!, registeredById: p.id }
      });
      const rows = [
        ...splitLines(allergiesText).map((t) => ({ patientId: patient.id, type: 'ALLERGY' as const, text: t, hospitalId: p.hospitalId!, recordedById: p.id })),
        ...splitLines(conditionsText).map((t) => ({ patientId: patient.id, type: 'CONDITION' as const, text: t, hospitalId: p.hospitalId!, recordedById: p.id }))
      ];
      if (rows.length) await tx.allergyCondition.createMany({ data: rows });
      return patient;
    });
    await this.audit.log(req, `Registered patient ${fullName} (${patientNumber})`, { entityType: 'patient', entityId: created.id });
    return { id: created.id, patientNumber: created.patientNumber, fullName: created.fullName };
  }

  async patientView(p: Principal, id: string, req: AuthRequest, print = false) {
    const record = await loadPatientRecord(this.db, id);
    const canRead = p.permissions.includes('visits.read');
    const out = {
      ...record,
      currentMedicines: canRead ? record.currentMedicines : [],
      visits: canRead ? record.visits : [],
      capabilities: {
        canEditDetails: p.permissions.includes('patients.edit') && record.patient.registeredByHospitalId === p.hospitalId,
        canManageAlerts: p.permissions.includes('allergies.manage'),
        canReadHistory: canRead,
        canStartVisit: p.permissions.includes('visits.start'),
        canBookAppointment: p.permissions.includes('appointments.book'),
        canSeeAppointments: p.permissions.includes('appointments.see'),
        canPrescribe: p.permissions.includes('prescriptions.manage'),
        canRecordTreatment: p.permissions.includes('treatments.record'),
        canOrderLab: p.permissions.includes('labs.order'),
        canEnterLabResult: p.permissions.includes('labs.result'),
        canUploadDocs: p.permissions.includes('documents.upload'),
        canEditDocs: p.permissions.includes('documents.edit')
      },
      editableAlertIds: record.alerts.filter((a) => a.hospitalId === p.hospitalId).map((a) => a.id)
    };
    await this.audit.log(req, `${print ? 'Opened the printable record of' : 'Opened the record of'} patient ${record.patient.patientNumber}`);
    return out;
  }

  async updatePatient(p: Principal, id: string, body: Record<string, unknown>, req: AuthRequest) {
    const patient = await this.db.patient.findUnique({ where: { id } });
    if (!patient) throw failure(404, 'NOT_FOUND', 'Patient not found');
    if (patient.registeredByHospitalId !== p.hospitalId) throw failure(403, 'FORBIDDEN', 'Only the hospital that registered this patient can edit their details');
    const data: Prisma.PatientUncheckedUpdateInput = {};
    const changed: string[] = [];
    if (body.fullName !== undefined) { data.fullName = text(body.fullName, 'Full name', { min: 2, max: 160 }); changed.push('Full name'); }
    if (body.motherName !== undefined) { data.motherName = text(body.motherName, 'Mother’s full name', { min: 2, max: 160 }); changed.push('Mother’s full name'); }
    if (body.dateOfBirth !== undefined) {
      const dob = dateOnly(body.dateOfBirth, 'Date of birth') as Date;
      if (dob.getTime() > Date.now()) throw failure(400, 'VALIDATION_ERROR', 'Date of birth cannot be in the future');
      data.dateOfBirth = dob; changed.push('Date of birth');
    }
    if (body.gender !== undefined) { data.gender = oneOf(body.gender, 'Gender', GENDERS); changed.push('Gender'); }
    if (body.bloodGroup !== undefined) {
      data.bloodGroup = body.bloodGroup === null || body.bloodGroup === '' ? null : oneOf(body.bloodGroup, 'Blood group', BLOOD_GROUPS as unknown as readonly string[]);
      changed.push('Blood group');
    }
    if (body.nationalId !== undefined) {
      const nid = nullableText(body.nationalId, 'National ID or passport', { max: 60 }) ?? null;
      if (nid && nid !== patient.nationalId) {
        const owner = await this.db.patient.findUnique({ where: { nationalId: nid } });
        if (owner && owner.id !== id) throw failure(409, 'CONFLICT', 'That national ID or passport is already registered');
      }
      data.nationalId = nid; changed.push('National ID or passport');
    }
    const nullableFields: [string, keyof Prisma.PatientUncheckedUpdateInput, string, number][] = [
      ['phone', 'phone', 'Phone', 40], ['city', 'city', 'City', 80], ['address', 'address', 'Address', 200],
      ['emergencyContactName', 'emergencyContactName', 'Emergency contact name', 120], ['emergencyContactPhone', 'emergencyContactPhone', 'Emergency contact phone', 40]
    ];
    for (const [key, col, label, max] of nullableFields) {
      if (body[key] !== undefined) {
        (data as Record<string, unknown>)[col] = nullableText(body[key], label, { max }) ?? null;
        changed.push(label);
      }
    }
    if (!changed.length) throw failure(400, 'VALIDATION_ERROR', 'Provide at least one field');
    const updated = await this.db.patient.update({ where: { id }, data });
    await this.audit.log(req, `Edited details of patient ${updated.patientNumber}`, { fieldsChanged: changed.join(', '), entityType: 'patient', entityId: id });
    return { ok: true, patient: { id: updated.id } };
  }

  async addAlert(p: Principal, patientId: string, body: Record<string, unknown>, req: AuthRequest) {
    const patient = await this.db.patient.findUnique({ where: { id: patientId } });
    if (!patient) throw failure(404, 'NOT_FOUND', 'Patient not found');
    const type = oneOf(body.type, 'Type', ALERT_TYPES);
    const alertText = text(body.text, 'Allergy or condition', { min: 1, max: 300 })!;
    const alert = await this.db.allergyCondition.create({ data: { patientId, type, text: alertText, hospitalId: p.hospitalId!, recordedById: p.id } });
    await this.audit.log(req, `Added ${ALERT_TYPE_LABELS[type].toLowerCase()} "${alertText}" to patient ${patient.patientNumber}`, { entityType: 'patient', entityId: patientId });
    return { id: alert.id };
  }

  async updateAlert(p: Principal, id: string, body: Record<string, unknown>, req: AuthRequest) {
    const alert = await this.db.allergyCondition.findUnique({ where: { id }, include: { patient: { select: { patientNumber: true } } } });
    if (!alert) throw failure(404, 'NOT_FOUND', 'Allergy or condition not found');
    if (alert.hospitalId !== p.hospitalId) throw failure(403, 'FORBIDDEN', 'Only the hospital that recorded this can change it');
    const data: Prisma.AllergyConditionUncheckedUpdateInput = {};
    const changed: string[] = [];
    if (body.text !== undefined) {
      const next = text(body.text, 'Allergy or condition', { min: 1, max: 300 })!;
      if (next !== alert.text) { data.previousText = alert.text; data.text = next; changed.push('Text'); }
    }
    if (body.active !== undefined) {
      const active = bool(body.active, 'Active');
      if (active !== alert.active) {
        data.active = active;
        data.endedAt = active ? null : new Date();
        data.endedById = active ? null : p.id;
        changed.push(active ? 'Status: active again' : 'Status: no longer applies');
      }
    }
    if (!changed.length) throw failure(400, 'VALIDATION_ERROR', 'Nothing to change');
    await this.db.allergyCondition.update({ where: { id }, data });
    await this.audit.log(req, `Changed ${ALERT_TYPE_LABELS[alert.type].toLowerCase()} "${alert.text}" for patient ${alert.patient.patientNumber}`, { fieldsChanged: changed.join(', '), entityType: 'patient', entityId: alert.patientId });
    return { ok: true };
  }

  // ---------------------------------------------------------------- people / visits
  async doctors(p: Principal) {
    const rows = await this.db.user.findMany({ where: { hospitalId: p.hospitalId!, active: true, role: { isDoctor: true } }, select: { id: true, name: true, specialisation: true }, orderBy: { name: 'asc' } });
    return rows;
  }

  async staffOptions(p: Principal) {
    const rows = await this.db.user.findMany({ where: { hospitalId: p.hospitalId!, active: true }, include: { role: { select: { name: true } } }, orderBy: { name: 'asc' } });
    return rows.map((u) => ({ id: u.id, name: u.name, roleName: u.role?.name ?? '' }));
  }

  private async validateDoctor(p: Principal, doctorId: unknown): Promise<string | null> {
    if (doctorId === undefined || doctorId === null || doctorId === '') return null;
    const id = text(doctorId, 'Doctor', { max: 80 })!;
    const doctor = await this.db.user.findFirst({ where: { id, hospitalId: p.hospitalId!, active: true, role: { isDoctor: true } } });
    if (!doctor) throw failure(400, 'VALIDATION_ERROR', 'Choose a doctor who works at this hospital');
    return doctor.id;
  }

  async startVisit(p: Principal, patientId: string, body: Record<string, unknown>, req: AuthRequest) {
    const patient = await this.db.patient.findUnique({ where: { id: patientId } });
    if (!patient) throw failure(404, 'NOT_FOUND', 'Patient not found');
    const type = oneOf(body.type, 'Visit type', VISIT_TYPES);
    const reason = text(body.reason, 'Reason for visit', { min: 1, max: 2000 })!;
    const doctorId = await this.validateDoctor(p, body.doctorId);
    const data: Prisma.VisitUncheckedCreateInput = {
      patientId, hospitalId: p.hospitalId!, type, reason, doctorId, createdById: p.id, status: 'OPEN'
    };
    data.temperature = parseOptionalNumber(body, 'temperature', 20, 50) ?? null;
    data.systolic = parseOptionalNumber(body, 'systolic', 40, 300, true) ?? null;
    data.diastolic = parseOptionalNumber(body, 'diastolic', 20, 200, true) ?? null;
    data.pulse = parseOptionalNumber(body, 'pulse', 20, 250, true) ?? null;
    data.oxygen = parseOptionalNumber(body, 'oxygen', 30, 100, true) ?? null;
    data.weight = parseOptionalNumber(body, 'weight', 0.5, 500) ?? null;
    data.height = parseOptionalNumber(body, 'height', 20, 300) ?? null;
    const diagnosisFields = ['examinationNotes', 'diagnosis', 'treatmentPlan', 'followUpDate'];
    const hasDiagnosisFields = diagnosisFields.some((k) => body[k] !== undefined && body[k] !== null && body[k] !== '');
    if (hasDiagnosisFields) {
      if (!p.permissions.includes('visits.diagnose')) throw failure(403, 'FORBIDDEN', 'You do not have permission to record a diagnosis');
      data.examinationNotes = nullableText(body.examinationNotes, 'Examination and notes', { max: 4000 }) ?? null;
      data.diagnosis = nullableText(body.diagnosis, 'Diagnosis', { max: 2000 }) ?? null;
      data.treatmentPlan = nullableText(body.treatmentPlan, 'Treatment plan', { max: 4000 }) ?? null;
      data.followUpDate = dateOnly(body.followUpDate, 'Follow-up date', true) ?? null;
    }
    const created = await this.db.$transaction(async (tx) => {
      if (body.appointmentId) {
        const apptId = text(body.appointmentId, 'Appointment', { max: 80 })!;
        const appt = await tx.appointment.findFirst({ where: { id: apptId, patientId, hospitalId: p.hospitalId!, status: 'SCHEDULED' } });
        if (!appt) throw failure(400, 'VALIDATION_ERROR', 'That appointment is no longer scheduled');
        await tx.appointment.update({ where: { id: appt.id }, data: { status: 'ARRIVED' } });
        data.appointmentId = appt.id;
      }
      return tx.visit.create({ data });
    });
    await this.audit.log(req, `Started a new visit for patient ${patient.patientNumber}`, { entityType: 'visit', entityId: created.id });
    return { id: created.id };
  }

  async visitView(p: Principal, id: string, req: AuthRequest) {
    const visitRow = await this.db.visit.findUnique({ where: { id }, select: { patientId: true } });
    if (!visitRow) throw failure(404, 'NOT_FOUND', 'Visit not found');
    const record = await loadPatientRecord(this.db, visitRow.patientId);
    const visit = record.visits.find((v) => v.id === id);
    if (!visit) throw failure(404, 'NOT_FOUND', 'Visit not found');
    const own = visit.hospitalId === p.hospitalId;
    await this.audit.log(req, `Opened visit #${visit.sequence} of patient ${record.patient.patientNumber}`, { entityType: 'visit', entityId: id });
    return {
      visit,
      patient: {
        id: record.patient.id, fullName: record.patient.fullName, patientNumber: record.patient.patientNumber,
        dateOfBirth: record.patient.dateOfBirth, age: record.patient.age, gender: record.patient.gender,
        bloodGroup: record.patient.bloodGroup, alerts: record.alerts
      },
      capabilities: {
        ownHospital: own,
        canEditOpen: own && visit.status === 'OPEN' && p.permissions.includes('visits.edit'),
        canDiagnose: own && p.permissions.includes('visits.diagnose'),
        canPrescribe: own && p.permissions.includes('prescriptions.manage'),
        canRecordTreatment: own && p.permissions.includes('treatments.record'),
        canOrderLab: own && p.permissions.includes('labs.order'),
        canEnterLabResult: own && p.permissions.includes('labs.result'),
        canUploadDocs: own && p.permissions.includes('documents.upload'),
        canEditDocs: own && p.permissions.includes('documents.edit'),
        canComplete: own && p.permissions.includes('visits.diagnose')
      }
    };
  }

  async updateVisit(p: Principal, id: string, body: Record<string, unknown>, req: AuthRequest) {
    const visit = await this.db.visit.findUnique({ where: { id }, include: { patient: { select: { patientNumber: true } } } });
    if (!visit) throw failure(404, 'NOT_FOUND', 'Visit not found');
    const doctorRecord = visit.doctorId ? await this.db.user.findUnique({ where: { id: visit.doctorId }, select: { name: true } }) : null;
    if (visit.hospitalId !== p.hospitalId) throw failure(403, 'FORBIDDEN', 'Visits from another hospital are read-only. Start a new visit instead.');
    const canDiagnose = p.permissions.includes('visits.diagnose');
    if (visit.status === 'COMPLETED' && !canDiagnose) throw failure(403, 'FORBIDDEN', 'Only someone who can diagnose can correct a completed visit');
    if (visit.status === 'OPEN' && !p.permissions.includes('visits.edit') && !canDiagnose) throw failure(403, 'FORBIDDEN', 'You do not have permission to edit this visit');

    const data: Prisma.VisitUncheckedUpdateInput = {};
    const changes: { field: string; oldValue: string | null; newValue: string | null }[] = [];
    const vitalsLabels: [string, string, number, number, boolean][] = [
      ['temperature', 'Temperature', 20, 50, false], ['systolic', 'Systolic', 40, 300, true], ['diastolic', 'Diastolic', 20, 200, true],
      ['pulse', 'Pulse', 20, 250, true], ['oxygen', 'Oxygen', 30, 100, true], ['weight', 'Weight', 0.5, 500, false], ['height', 'Height', 20, 300, false]
    ];
    if (body.type !== undefined) {
      const next = oneOf(body.type, 'Visit type', VISIT_TYPES);
      if (next !== visit.type) changes.push({ field: 'Visit type', oldValue: VISIT_TYPE_LABELS[visit.type], newValue: VISIT_TYPE_LABELS[next] });
      data.type = next;
    }
    if (body.reason !== undefined) {
      const next = text(body.reason, 'Reason for visit', { min: 1, max: 2000 })!;
      if (next !== visit.reason) changes.push({ field: 'Reason for visit', oldValue: visit.reason, newValue: next });
      data.reason = next;
    }
    if ('doctorId' in body) {
      const next = await this.validateDoctor(p, body.doctorId);
      if (next !== visit.doctorId) changes.push({ field: 'Doctor', oldValue: doctorRecord?.name ?? 'Not assigned', newValue: next ? (await this.db.user.findUnique({ where: { id: next }, select: { name: true } }))?.name ?? 'Not assigned' : 'Not assigned' });
      data.doctorId = next;
    }
    for (const [key, label, min, max, integer] of vitalsLabels) {
      if (key in body) {
        const next = parseOptionalNumber(body, key, min, max, integer) ?? null;
        const old = (visit as unknown as Record<string, number | null>)[key];
        if (next !== old) changes.push({ field: label, oldValue: old === null ? null : String(old), newValue: next === null ? null : String(next) });
        (data as Record<string, unknown>)[key] = next;
      }
    }
    const clinicalFields: [string, string, number][] = [['examinationNotes', 'Examination and notes', 4000], ['diagnosis', 'Diagnosis', 2000], ['treatmentPlan', 'Treatment plan', 4000]];
    for (const [key, label, max] of clinicalFields) {
      if (key in body) {
        if (!canDiagnose) throw failure(403, 'FORBIDDEN', 'You do not have permission to write the diagnosis and plan');
        const next = nullableText(body[key], label, { max }) ?? null;
        const old = (visit as unknown as Record<string, string | null>)[key];
        if (next !== old) changes.push({ field: label, oldValue: old, newValue: next });
        (data as Record<string, unknown>)[key] = next;
      }
    }
    if (body.followUpDate !== undefined) {
      if (!canDiagnose) throw failure(403, 'FORBIDDEN', 'You do not have permission to write the diagnosis and plan');
      const next = dateOnly(body.followUpDate, 'Follow-up date', true) ?? null;
      const old = toDateStr(visit.followUpDate);
      if (toDateStr(next) !== old) changes.push({ field: 'Follow-up date', oldValue: old, newValue: toDateStr(next) });
      data.followUpDate = next;
    }
    const completing = body.complete === true;
    const diagnosisAfter = data.diagnosis !== undefined ? data.diagnosis : visit.diagnosis;
    if (completing) {
      if (!canDiagnose) throw failure(403, 'FORBIDDEN', 'You do not have permission to complete a visit');
      if (!diagnosisAfter || !String(diagnosisAfter).trim()) throw failure(400, 'VALIDATION_ERROR', 'Diagnosis is required to complete the visit');
      if (visit.status !== 'COMPLETED') {
        data.status = 'COMPLETED'; data.completedAt = new Date(); data.completedById = p.id;
        changes.push({ field: 'Status', oldValue: 'Open', newValue: 'Completed' });
      }
    }
    if (!changes.length && !completing) return { id, status: visit.status, message: 'No changes' };
    await this.db.$transaction(async (tx) => {
      await tx.visit.update({ where: { id }, data });
      if (changes.length) {
        await tx.visitChange.createMany({ data: changes.map((c) => ({ visitId: id, hospitalId: visit.hospitalId, userId: p.id, field: c.field, oldValue: c.oldValue, newValue: c.newValue })) });
      }
    });
    const seq = await this.db.visit.count({ where: { patientId: visit.patientId, createdAt: { lte: visit.createdAt } } });
    await this.audit.log(req, `${completing ? 'Completed' : 'Updated'} visit #${seq} of patient ${visit.patient.patientNumber}`, { fieldsChanged: changes.map((c) => c.field).join(', ') || null, entityType: 'visit', entityId: id });
    return { id, status: completing ? 'COMPLETED' : visit.status };
  }

  // ---------------------------------------------------------------- prescriptions & treatments
  private allergyMatch(medicine: string, alerts: { text: string }[]): string | null {
    const med = medicine.toLowerCase();
    for (const alert of alerts) {
      const text = alert.text.toLowerCase();
      const tokens = text.split(/[^a-z0-9]+/).filter((t) => t.length >= 4);
      if (tokens.some((t) => med.includes(t))) return alert.text;
    }
    return null;
  }

  async addPrescription(p: Principal, visitId: string, body: Record<string, unknown>, req: AuthRequest) {
    const visit = await this.db.visit.findUnique({ where: { id: visitId }, include: { patient: { select: { id: true, patientNumber: true } } } });
    if (!visit) throw failure(404, 'NOT_FOUND', 'Visit not found');
    if (visit.hospitalId !== p.hospitalId) throw failure(403, 'FORBIDDEN', 'Visits from another hospital are read-only');
    const medicine = text(body.medicine, 'Medicine', { min: 1, max: 160 })!;
    const dose = text(body.dose, 'Dose', { min: 1, max: 80 })!;
    const frequency = text(body.frequency, 'How often', { min: 1, max: 80 })!;
    let days: number | null = null;
    if (body.days !== undefined && body.days !== null && body.days !== '') {
      const n = num(body.days, 'Days', { integer: true, min: 1, max: 365 });
      days = n as number;
    }
    const instructions = nullableText(body.instructions, 'Instructions', { max: 500 }) ?? null;
    const alerts = await this.db.allergyCondition.findMany({ where: { patientId: visit.patientId, type: 'ALLERGY', active: true }, select: { text: true } });
    const match = this.allergyMatch(medicine, alerts);
    if (match && body.overrideAllergyWarning !== true) {
      throw failure(409, 'ALLERGY_WARNING', `This patient is allergic to: ${match}. Confirm before prescribing.`, { allergy: match });
    }
    const rx = await this.db.prescription.create({ data: { visitId, hospitalId: visit.hospitalId, medicine, dose, frequency, days, instructions, prescribedById: p.id } });
    await this.audit.log(req, `Prescribed ${medicine} for patient ${visit.patient.patientNumber}`, { entityType: 'visit', entityId: visitId });
    return { id: rx.id };
  }

  async updatePrescription(p: Principal, id: string, body: Record<string, unknown>, req: AuthRequest) {
    const rx = await this.db.prescription.findUnique({ where: { id }, include: { visit: { select: { patientId: true, patient: { select: { patientNumber: true } } } } } });
    if (!rx) throw failure(404, 'NOT_FOUND', 'Prescription not found');
    if (rx.hospitalId !== p.hospitalId) throw failure(403, 'FORBIDDEN', 'Only the hospital that prescribed this can change it');
    if (body.action === 'stop') {
      if (rx.stoppedAt) throw failure(409, 'CONFLICT', 'This prescription is already stopped');
      const reason = nullableText(body.reason, 'Reason', { max: 300 }) ?? null;
      await this.db.prescription.update({ where: { id }, data: { stoppedAt: new Date(), stoppedById: p.id, stopReason: reason } });
      await this.audit.log(req, `Stopped ${rx.medicine} for patient ${rx.visit.patient.patientNumber}`, { fieldsChanged: 'Status: stopped', entityType: 'visit', entityId: rx.visitId });
      return { ok: true };
    }
    if (rx.stoppedAt) throw failure(409, 'CONFLICT', 'Stopped prescriptions cannot be edited');
    const data: Prisma.PrescriptionUncheckedUpdateInput = {};
    const changed: string[] = [];
    if (body.medicine !== undefined) { data.medicine = text(body.medicine, 'Medicine', { min: 1, max: 160 }); changed.push('Medicine'); }
    if (body.dose !== undefined) { data.dose = text(body.dose, 'Dose', { min: 1, max: 80 }); changed.push('Dose'); }
    if (body.frequency !== undefined) { data.frequency = text(body.frequency, 'How often', { min: 1, max: 80 }); changed.push('How often'); }
    if (body.days !== undefined) { data.days = body.days === null || body.days === '' ? null : num(body.days, 'Days', { integer: true, min: 1, max: 365 }); changed.push('Days'); }
    if (body.instructions !== undefined) { data.instructions = nullableText(body.instructions, 'Instructions', { max: 500 }) ?? null; changed.push('Instructions'); }
    if (!changed.length) throw failure(400, 'VALIDATION_ERROR', 'Nothing to change');
    await this.db.prescription.update({ where: { id }, data });
    await this.audit.log(req, `Changed prescription ${rx.medicine} for patient ${rx.visit.patient.patientNumber}`, { fieldsChanged: changed.join(', '), entityType: 'visit', entityId: rx.visitId });
    return { ok: true };
  }

  async addTreatment(p: Principal, visitId: string, body: Record<string, unknown>, req: AuthRequest) {
    const visit = await this.db.visit.findUnique({ where: { id: visitId }, include: { patient: { select: { patientNumber: true } } } });
    if (!visit) throw failure(404, 'NOT_FOUND', 'Visit not found');
    if (visit.hospitalId !== p.hospitalId) throw failure(403, 'FORBIDDEN', 'Visits from another hospital are read-only');
    const type = oneOf(body.type, 'Type', TREATMENT_TYPES);
    const name = text(body.name, 'Medicine or procedure', { min: 1, max: 200 })!;
    const dose = nullableText(body.dose, 'Dose or amount', { max: 80 }) ?? null;
    const notes = nullableText(body.notes, 'Notes', { max: 500 }) ?? null;
    const givenAt = dateTime(body.givenAt, 'Time given');
    let givenById = p.id;
    if (body.givenById !== undefined && body.givenById !== null && body.givenById !== '') {
      const gid = text(body.givenById, 'Given by', { max: 80 })!;
      const giver = await this.db.user.findFirst({ where: { id: gid, hospitalId: p.hospitalId!, active: true } });
      if (!giver) throw failure(400, 'VALIDATION_ERROR', 'Choose someone who works at this hospital');
      givenById = giver.id;
    }
    const row = await this.db.treatmentGiven.create({ data: { visitId, hospitalId: visit.hospitalId, type, name, dose, notes, givenAt, givenById } });
    await this.audit.log(req, `Recorded ${TREATMENT_TYPE_LABELS[type].toLowerCase()} "${name}" as given to patient ${visit.patient.patientNumber}`, { entityType: 'visit', entityId: visitId });
    return { id: row.id };
  }

  async voidTreatment(p: Principal, id: string, body: Record<string, unknown>, req: AuthRequest) {
    const row = await this.db.treatmentGiven.findUnique({ where: { id }, include: { visit: { select: { patientId: true, patient: { select: { patientNumber: true } } } } } });
    if (!row) throw failure(404, 'NOT_FOUND', 'Treatment not found');
    if (row.hospitalId !== p.hospitalId) throw failure(403, 'FORBIDDEN', 'Only the hospital that recorded this can change it');
    if (row.voidedAt) throw failure(409, 'CONFLICT', 'This treatment is already marked as entered by mistake');
    const reason = text(body.reason, 'Reason', { min: 1, max: 300 })!;
    await this.db.treatmentGiven.update({ where: { id }, data: { voidedAt: new Date(), voidedById: p.id, voidReason: reason } });
    await this.audit.log(req, `Marked treatment "${row.name}" as entered by mistake for patient ${row.visit.patient.patientNumber}`, { fieldsChanged: 'Status: entered by mistake', entityType: 'visit', entityId: row.visitId });
    return { ok: true };
  }

  // ---------------------------------------------------------------- labs & documents
  async orderLab(p: Principal, visitId: string, body: Record<string, unknown>, req: AuthRequest) {
    const visit = await this.db.visit.findUnique({ where: { id: visitId }, include: { patient: { select: { patientNumber: true } } } });
    if (!visit) throw failure(404, 'NOT_FOUND', 'Visit not found');
    if (visit.hospitalId !== p.hospitalId) throw failure(403, 'FORBIDDEN', 'Visits from another hospital are read-only');
    const name = text(body.name, 'Test name', { min: 1, max: 160 })!;
    const row = await this.db.labTest.create({ data: { visitId, hospitalId: visit.hospitalId, name, orderedById: p.id } });
    await this.audit.log(req, `Ordered lab test "${name}" for patient ${visit.patient.patientNumber}`, { entityType: 'visit', entityId: visitId });
    return { id: row.id };
  }

  async saveLabResult(p: Principal, id: string, body: Record<string, unknown>, req: AuthRequest) {
    const lab = await this.db.labTest.findUnique({ where: { id }, include: { visit: { select: { patientId: true, patient: { select: { patientNumber: true } } } } } });
    if (!lab) throw failure(404, 'NOT_FOUND', 'Lab test not found');
    if (lab.hospitalId !== p.hospitalId) throw failure(403, 'FORBIDDEN', 'Only the hospital that ordered this test can enter its result');
    const result = text(body.result, 'Result', { min: 1, max: 300 })!;
    const unit = nullableText(body.unit, 'Unit', { max: 40 }) ?? null;
    const normalRange = nullableText(body.normalRange, 'Normal range', { max: 120 }) ?? null;
    const abnormal = body.abnormal === undefined ? lab.abnormal : bool(body.abnormal, 'Abnormal')!;
    await this.db.labTest.update({ where: { id }, data: { result, unit, normalRange, abnormal, status: 'COMPLETED', resultedById: p.id, resultedAt: new Date() } });
    await this.audit.log(req, `${lab.status === 'COMPLETED' ? 'Changed' : 'Entered'} result for lab test "${lab.name}" for patient ${lab.visit.patient.patientNumber}`, { fieldsChanged: 'Result', entityType: 'visit', entityId: lab.visitId });
    return { ok: true };
  }

  async uploadDocument(p: Principal, visitId: string, body: Record<string, unknown>, req: AuthRequest) {
    const visit = await this.db.visit.findUnique({ where: { id: visitId }, include: { patient: { select: { patientNumber: true } } } });
    if (!visit) throw failure(404, 'NOT_FOUND', 'Visit not found');
    if (visit.hospitalId !== p.hospitalId) throw failure(403, 'FORBIDDEN', 'Visits from another hospital are read-only');
    const name = text(body.name, 'Document name', { min: 1, max: 160 })!;
    const fileName = text(body.fileName, 'File name', { min: 1, max: 255 })!;
    const mimeType = text(body.mimeType, 'File type', { max: 80 })!;
    if (!ALLOWED_MIME.includes(mimeType)) throw failure(400, 'VALIDATION_ERROR', 'Only JPG, PNG, WebP or PDF files can be uploaded');
    if (typeof body.data !== 'string') throw failure(400, 'VALIDATION_ERROR', 'Choose a file to upload');
    const base64 = body.data.includes(',') ? body.data.slice(body.data.indexOf(',') + 1) : body.data;
    let buffer: Buffer;
    try { buffer = Buffer.from(base64, 'base64'); } catch { throw failure(400, 'VALIDATION_ERROR', 'The file could not be read'); }
    if (!buffer.length) throw failure(400, 'VALIDATION_ERROR', 'The file is empty');
    if (buffer.length > 10 * 1024 * 1024) throw failure(400, 'VALIDATION_ERROR', 'Each file must be 10 MB or smaller');
    const count = await this.db.document.count({ where: { visitId, removedAt: null } });
    if (count >= 3) throw failure(409, 'CONFLICT', 'A visit can have at most 3 active documents');
    const row = await this.db.document.create({ data: { visitId, hospitalId: visit.hospitalId, name, fileName, mimeType, size: buffer.length, data: buffer.toString('base64'), uploadedById: p.id } });
    await this.audit.log(req, `Uploaded document "${name}" to patient ${visit.patient.patientNumber}`, { entityType: 'visit', entityId: visitId });
    return { id: row.id };
  }

  async updateDocument(p: Principal, id: string, body: Record<string, unknown>, req: AuthRequest) {
    const doc = await this.db.document.findUnique({ where: { id }, include: { visit: { select: { patientId: true, patient: { select: { patientNumber: true } } } } } });
    if (!doc) throw failure(404, 'NOT_FOUND', 'Document not found');
    if (doc.hospitalId !== p.hospitalId) throw failure(403, 'FORBIDDEN', 'Only the hospital that uploaded this can change it');
    if (body.remove === true) {
      if (doc.removedAt) throw failure(409, 'CONFLICT', 'This document was already removed');
      const reason = text(body.reason, 'Reason', { min: 1, max: 300 })!;
      await this.db.document.update({ where: { id }, data: { removedAt: new Date(), removedById: p.id, removedReason: reason } });
      await this.audit.log(req, `Removed document "${doc.name}" from patient ${doc.visit.patient.patientNumber}`, { fieldsChanged: `Reason: ${reason}`, entityType: 'visit', entityId: doc.visitId });
      return { ok: true };
    }
    if (doc.removedAt) throw failure(409, 'CONFLICT', 'Removed documents cannot be renamed');
    const name = text(body.name, 'Document name', { min: 1, max: 160 })!;
    await this.db.document.update({ where: { id }, data: { name, renamedAt: new Date(), renamedById: p.id } });
    await this.audit.log(req, `Renamed document "${doc.name}" to "${name}" for patient ${doc.visit.patient.patientNumber}`, { fieldsChanged: 'Document name', entityType: 'visit', entityId: doc.visitId });
    return { ok: true };
  }

  async documentFile(p: Principal, id: string, res: Response) {
    const doc = await this.db.document.findUnique({ where: { id } });
    if (!doc) throw failure(404, 'NOT_FOUND', 'Document not found');
    if (doc.removedAt) throw failure(404, 'NOT_FOUND', 'Document was removed');
    const buffer = Buffer.from(doc.data, 'base64');
    res.setHeader('Content-Type', doc.mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${doc.fileName.replace(/["\r\n]/g, '')}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(buffer);
  }

  // ---------------------------------------------------------------- staff
  async listStaff(p: Principal) {
    const [hospital, users, doctors] = await Promise.all([
      this.db.hospital.findUnique({ where: { id: p.hospitalId! } }),
      this.db.user.findMany({ where: { hospitalId: p.hospitalId! }, include: { role: { select: { id: true, name: true, isDoctor: true } } }, orderBy: { createdAt: 'asc' } }),
      this.db.user.count({ where: { hospitalId: p.hospitalId!, active: true, role: { isDoctor: true } } })
    ]);
    const activeCount = users.filter((u) => u.active).length;
    const limit = hospital ? PLAN_LIMITS[hospital.plan] : null;
    return {
      subtitle: limit !== null ? `${activeCount} active accounts of ${limit}` : `${activeCount} active accounts`,
      activeCount, doctorsCount: doctors, plan: hospital?.plan ?? null, limit,
      rows: users.map((u) => ({
        id: u.id, name: u.name, email: u.email, roleId: u.roleId, roleName: u.role?.name ?? '', isDoctor: u.role?.isDoctor ?? false,
        specialisation: u.specialisation, jobTitle: u.jobTitle, phone: u.phone, licenseNumber: u.licenseNumber,
        active: u.active, lastSignInAt: u.lastSignInAt?.toISOString() ?? null
      }))
    };
  }

  private async hospitalLimit(hospitalId: string) {
    const hospital = await this.db.hospital.findUnique({ where: { id: hospitalId } });
    if (!hospital) throw failure(404, 'NOT_FOUND', 'Hospital not found');
    return { plan: hospital.plan, limit: PLAN_LIMITS[hospital.plan] };
  }

  async createStaff(p: Principal, body: Record<string, unknown>, req: AuthRequest) {
    const name = text(body.name, 'Full name', { min: 2, max: 120 })!;
    const mail = requiredEmail(body.email, 'Email');
    const roleId = text(body.roleId, 'Role', { max: 80 })!;
    const role = await this.db.role.findFirst({ where: { id: roleId, hospitalId: p.hospitalId! } });
    if (!role) throw failure(400, 'VALIDATION_ERROR', 'Choose a role for this hospital');
    if (role.name === 'Hospital admin' && p.roleName !== 'Hospital admin') throw failure(403, 'FORBIDDEN', 'Only a hospital administrator can create another hospital administrator');
    const phone = nullableText(body.phone, 'Phone', { max: 40 }) ?? null;
    const jobTitle = nullableText(body.jobTitle, 'Job title', { max: 120 }) ?? null;
    const specialisation = nullableText(body.specialisation, 'Specialization', { max: 120 }) ?? null;
    const licenseNumber = nullableText(body.licenseNumber, 'Medical license number', { max: 80 }) ?? null;
    if (role.isDoctor && (!specialisation || !licenseNumber)) throw failure(400, 'VALIDATION_ERROR', 'Specialization and medical license number are required for doctors');
    const tempPassword = password(body.password, 'Temporary password');
    const active = bool(body.active, 'Can sign in') ?? true;
    const { limit, plan } = await this.hospitalLimit(p.hospitalId!);
    const count = await this.db.user.count({ where: { hospitalId: p.hospitalId! } });
    if (limit !== null && count >= limit) throw failure(409, 'PLAN_LIMIT', `This hospital’s ${PLAN_LABELS[plan]} plan has reached its account limit`);
    if (await this.db.user.findUnique({ where: { email: mail } })) throw failure(409, 'CONFLICT', 'That email is already in use');
    const user = await this.db.user.create({
      data: { name, email: mail, phone, jobTitle, specialisation, licenseNumber, roleId: role.id, hospitalId: p.hospitalId!, passwordHash: await argon2.hash(tempPassword, { type: argon2.argon2id }), mustChangePassword: true, active }
    });
    await this.audit.log(req, `Registered ${role.name} account for ${name}`, { entityType: 'user', entityId: user.id });
    return { id: user.id };
  }

  async updateStaff(p: Principal, id: string, body: Record<string, unknown>, req: AuthRequest) {
    const target = await this.db.user.findFirst({ where: { id, hospitalId: p.hospitalId! }, include: { role: true } });
    if (!target) throw failure(404, 'NOT_FOUND', 'Account not found');
    const actorIsAdmin = p.roleName === 'Hospital admin';
    if (target.role?.name === 'Hospital admin' && !actorIsAdmin && target.id !== p.id) throw failure(403, 'FORBIDDEN', 'Only a hospital administrator can change another hospital administrator');
    const data: Prisma.UserUncheckedUpdateInput = {};
    const changed: string[] = [];
    let revoke = false;
    if (body.name !== undefined) { data.name = text(body.name, 'Full name', { min: 2, max: 120 }); changed.push('Name'); }
    if (body.email !== undefined) {
      const mail = requiredEmail(body.email, 'Email');
      if (mail !== target.email) {
        if (await this.db.user.findUnique({ where: { email: mail } })) throw failure(409, 'CONFLICT', 'That email is already in use');
        data.email = mail; changed.push('Email');
      }
    }
    if (body.phone !== undefined) { data.phone = nullableText(body.phone, 'Phone', { max: 40 }) ?? null; changed.push('Phone'); }
    if (body.jobTitle !== undefined) { data.jobTitle = nullableText(body.jobTitle, 'Job title', { max: 120 }) ?? null; changed.push('Job title'); }
    if (body.specialisation !== undefined) { data.specialisation = nullableText(body.specialisation, 'Specialization', { max: 120 }) ?? null; changed.push('Specialization'); }
    if (body.licenseNumber !== undefined) { data.licenseNumber = nullableText(body.licenseNumber, 'Medical license number', { max: 80 }) ?? null; changed.push('Medical license number'); }
    let nextRole = target.role;
    if (body.roleId !== undefined) {
      const roleId = text(body.roleId, 'Role', { max: 80 })!;
      const role = await this.db.role.findFirst({ where: { id: roleId, hospitalId: p.hospitalId! } });
      if (!role) throw failure(400, 'VALIDATION_ERROR', 'Choose a role for this hospital');
      if (role.name === 'Hospital admin' && !actorIsAdmin) throw failure(403, 'FORBIDDEN', 'Only a hospital administrator can give that role');
      data.roleId = role.id;
      if (role.id !== target.roleId) changed.push('Role');
      nextRole = role;
    }
    if (body.active !== undefined) {
      const active = bool(body.active, 'Can sign in');
      if (active === false && target.id === p.id) throw failure(400, 'VALIDATION_ERROR', 'You cannot turn off your own sign-in');
      data.active = active; changed.push('Can sign in');
      if (!active) revoke = true;
    }
    const finalSpec = body.specialisation !== undefined ? (data.specialisation as string | null) : target.specialisation;
    const finalLicense = body.licenseNumber !== undefined ? (data.licenseNumber as string | null) : target.licenseNumber;
    if (nextRole?.isDoctor && (!finalSpec || !finalLicense)) throw failure(400, 'VALIDATION_ERROR', 'Specialization and medical license number are required for doctors');
    if (body.password !== undefined && body.password !== null && body.password !== '') {
      const pass = password(body.password, 'Temporary password');
      data.passwordHash = await argon2.hash(pass, { type: argon2.argon2id });
      data.mustChangePassword = true;
      changed.push('Temporary password'); revoke = true;
    }
    if (!changed.length) throw failure(400, 'VALIDATION_ERROR', 'Provide at least one field');
    await this.db.$transaction(async (tx) => {
      await tx.user.update({ where: { id }, data });
      if (revoke) await tx.session.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
    });
    await this.audit.log(req, `Edited staff account ${target.name}`, { fieldsChanged: changed.join(', '), entityType: 'user', entityId: id });
    return { ok: true };
  }

  // ---------------------------------------------------------------- roles
  async listRoles(p: Principal) {
    const roles = await this.db.role.findMany({ where: { hospitalId: p.hospitalId! }, include: { _count: { select: { users: true } } }, orderBy: { name: 'asc' } });
    return roles.map((r) => ({
      id: r.id, name: r.name, description: r.description, isStandard: r.isStandard, isDoctor: r.isDoctor,
      permissions: r.permissions, permissionCount: r.permissions.length, people: r._count.users
    }));
  }

  async getRole(p: Principal, id: string) {
    const role = await this.db.role.findFirst({ where: { id, hospitalId: p.hospitalId! }, include: { _count: { select: { users: true } } } });
    if (!role) throw failure(404, 'NOT_FOUND', 'Role not found');
    return { id: role.id, name: role.name, description: role.description, isStandard: role.isStandard, isDoctor: role.isDoctor, permissions: role.permissions, people: role._count.users };
  }

  async createRole(p: Principal, body: Record<string, unknown>, req: AuthRequest) {
    const name = text(body.name, 'Role name', { min: 2, max: 80 })!;
    const description = nullableText(body.description, 'Description', { max: 300 }) ?? null;
    const isDoctor = bool(body.isDoctor, 'People with this role are doctors') ?? false;
    const permissions = checkedPermissions(body.permissions);
    if (await this.db.role.findFirst({ where: { hospitalId: p.hospitalId!, name: { equals: name, mode: 'insensitive' } } })) throw failure(409, 'CONFLICT', 'A role with that name already exists');
    const role = await this.db.role.create({ data: { hospitalId: p.hospitalId!, name, description, isDoctor, isStandard: false, permissions } });
    await this.audit.log(req, `Created role ${name}`, { entityType: 'role', entityId: role.id });
    return { id: role.id };
  }

  async updateRole(p: Principal, id: string, body: Record<string, unknown>, req: AuthRequest) {
    const role = await this.db.role.findFirst({ where: { id, hospitalId: p.hospitalId! } });
    if (!role) throw failure(404, 'NOT_FOUND', 'Role not found');
    if (body.isDoctor !== undefined && body.isDoctor !== role.isDoctor) throw failure(400, 'VALIDATION_ERROR', 'Whether people with this role are doctors cannot be changed later');
    const data: Prisma.RoleUncheckedUpdateInput = {};
    const changed: string[] = [];
    if (body.name !== undefined) {
      const name = text(body.name, 'Role name', { min: 2, max: 80 })!;
      if (name !== role.name) {
        if (role.isStandard) throw failure(400, 'VALIDATION_ERROR', 'A standard role name cannot be changed');
        if (await this.db.role.findFirst({ where: { hospitalId: p.hospitalId!, name: { equals: name, mode: 'insensitive' }, id: { not: id } } })) throw failure(409, 'CONFLICT', 'A role with that name already exists');
        data.name = name; changed.push('Role name');
      }
    }
    if (body.description !== undefined) { data.description = nullableText(body.description, 'Description', { max: 300 }) ?? null; changed.push('Description'); }
    if (body.permissions !== undefined) {
      const permissions = checkedPermissions(body.permissions);
      data.permissions = permissions; changed.push('Permissions');
    }
    if (!changed.length) return { ok: true };
    await this.db.role.update({ where: { id }, data });
    await this.audit.log(req, `Edited role ${role.name}`, { fieldsChanged: changed.join(', '), entityType: 'role', entityId: id });
    return { ok: true };
  }

  async deleteRole(p: Principal, id: string, req: AuthRequest) {
    const role = await this.db.role.findFirst({ where: { id, hospitalId: p.hospitalId! }, include: { _count: { select: { users: true } } } });
    if (!role) throw failure(404, 'NOT_FOUND', 'Role not found');
    if (role.isStandard) throw failure(400, 'VALIDATION_ERROR', 'Standard roles cannot be deleted');
    if (role._count.users > 0) throw failure(409, 'CONFLICT', 'Move people to another role before deleting this role');
    await this.db.role.delete({ where: { id } });
    await this.audit.log(req, `Deleted role ${role.name}`, { entityType: 'role', entityId: id });
    return { ok: true };
  }

  // ---------------------------------------------------------------- activity & appointments
  async activity(p: Principal) {
    const logs = await this.db.auditLog.findMany({ where: { hospitalId: p.hospitalId! }, orderBy: { at: 'desc' }, take: 300, include: { hospital: { select: { name: true } }, searchAccount: { select: { name: true } } } });
    return logs.map((l) => ({
      id: l.id, at: l.at.toISOString(), actorName: l.actorName, actorType: l.actorType,
      organisation: l.hospital?.name ?? l.searchAccount?.name ?? '', activity: l.activity, fieldsChanged: l.fieldsChanged, ipAddress: l.ipAddress
    }));
  }

  async appointments(p: Principal, date?: string, doctorId?: string) {
    const { start, end, label } = localDayBounds(date);
    const where: Prisma.AppointmentWhereInput = { hospitalId: p.hospitalId!, scheduledAt: { gte: start, lt: end } };
    if (doctorId) where.doctorId = doctorId;
    const rows = await this.db.appointment.findMany({ where, include: { patient: { select: { id: true, fullName: true, phone: true } } }, orderBy: { scheduledAt: 'asc' } });
    const doctorIds = [...new Set(rows.map((r) => r.doctorId))];
    const doctors = await this.db.user.findMany({ where: { id: { in: doctorIds } }, select: { id: true, name: true } });
    const names = new Map(doctors.map((d) => [d.id, d.name]));
    return {
      date: label,
      rows: rows.map((a) => ({
        id: a.id, time: a.scheduledAt.toISOString(), patientId: a.patient.id, patientName: a.patient.fullName, phone: a.patient.phone,
        reason: a.reason, doctorId: a.doctorId, doctorName: names.get(a.doctorId) ?? 'Doctor', status: a.status as AppointmentStatus
      }))
    };
  }

  async bookAppointment(p: Principal, patientId: string, body: Record<string, unknown>, req: AuthRequest) {
    const patient = await this.db.patient.findUnique({ where: { id: patientId } });
    if (!patient) throw failure(404, 'NOT_FOUND', 'Patient not found');
    const doctorId = await this.validateDoctor(p, body.doctorId);
    if (!doctorId) throw failure(400, 'VALIDATION_ERROR', 'Choose a doctor');
    const scheduledAt = dateTime(body.scheduledAt, 'Date and time');
    if (scheduledAt.getTime() <= Date.now()) throw failure(400, 'VALIDATION_ERROR', 'Choose a future date and time');
    const reason = text(body.reason, 'Reason', { min: 1, max: 300 })!;
    const windowStart = new Date(scheduledAt.getTime() - 15 * 60000);
    const windowEnd = new Date(scheduledAt.getTime() + 15 * 60000);
    const clash = await this.db.appointment.findFirst({
      where: { hospitalId: p.hospitalId!, doctorId, status: { in: ['SCHEDULED', 'ARRIVED'] }, scheduledAt: { gt: windowStart, lt: windowEnd } }
    });
    if (clash) throw failure(409, 'CONFLICT', 'That doctor already has an appointment within 15 minutes of that time');
    const appt = await this.db.appointment.create({ data: { patientId, hospitalId: p.hospitalId!, doctorId, scheduledAt, reason, createdById: p.id } });
    await this.audit.log(req, `Booked an appointment for patient ${patient.patientNumber}`, { entityType: 'appointment', entityId: appt.id });
    return { id: appt.id };
  }

  async setAppointmentStatus(p: Principal, id: string, body: Record<string, unknown>, req: AuthRequest) {
    const appt = await this.db.appointment.findFirst({ where: { id, hospitalId: p.hospitalId! }, include: { patient: { select: { patientNumber: true } } } });
    if (!appt) throw failure(404, 'NOT_FOUND', 'Appointment not found');
    const status = oneOf(body.status, 'Status', ['CANCELLED', 'NO_SHOW'] as const);
    if (appt.status !== 'SCHEDULED') throw failure(409, 'CONFLICT', 'Only scheduled appointments can be changed');
    await this.db.appointment.update({ where: { id }, data: { status } });
    await this.audit.log(req, `Marked appointment for patient ${appt.patient.patientNumber} as ${status === 'NO_SHOW' ? 'no-show' : 'cancelled'}`, { entityType: 'appointment', entityId: id });
    return { ok: true };
  }

  planLabelFor(plan: Plan) { return PLAN_LABELS[plan]; }
}

@Controller('hospital') @UseGuards(SessionGuard)
export class HospitalController {
  constructor(private readonly service: HospitalService) {}

  @Get('dashboard') async dashboard(@Req() req: AuthRequest) { return this.service.dashboard(requireHospital(req)); }

  @Get('patients') async patients(@Req() req: AuthRequest, @Query('fullName') fullName?: string, @Query('motherName') motherName?: string) {
    return this.service.searchPatients(requireHospital(req, 'patients.find'), fullName, motherName);
  }
  @Post('patients/duplicates') async duplicates(@Req() req: AuthRequest, @Body() body: Record<string, unknown>) {
    requireHospital(req, 'patients.register');
    return this.service.checkDuplicates(body);
  }
  @Post('patients') async createPatient(@Req() req: AuthRequest, @Body() body: Record<string, unknown>) {
    return this.service.createPatient(requireHospital(req, 'patients.register'), body, req);
  }

  @Get('patients/:id') async patient(@Req() req: AuthRequest, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.service.patientView(requireHospital(req, 'patients.find'), id, req, false);
  }
  @Get('patients/:id/print') async print(@Req() req: AuthRequest, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.service.patientView(requireHospital(req, 'patients.find'), id, req, true);
  }
  @Patch('patients/:id') async editPatient(@Req() req: AuthRequest, @Param('id', new ParseUUIDPipe()) id: string, @Body() body: Record<string, unknown>) {
    return this.service.updatePatient(requireHospital(req, 'patients.edit'), id, body, req);
  }
  @Post('patients/:id/allergies') async addAlert(@Req() req: AuthRequest, @Param('id', new ParseUUIDPipe()) id: string, @Body() body: Record<string, unknown>) {
    return this.service.addAlert(requireHospital(req, 'allergies.manage'), id, body, req);
  }
  @Patch('alerts/:id') async editAlert(@Req() req: AuthRequest, @Param('id', new ParseUUIDPipe()) id: string, @Body() body: Record<string, unknown>) {
    return this.service.updateAlert(requireHospital(req, 'allergies.manage'), id, body, req);
  }

  @Get('doctors') async doctors(@Req() req: AuthRequest) { return this.service.doctors(requireHospital(req)); }
  @Get('staff-options') async staffOptions(@Req() req: AuthRequest) {
    const p = requireHospital(req);
    if (!['treatments.record', 'visits.edit', 'visits.diagnose'].some((perm) => p.permissions.includes(perm))) throw failure(403, 'FORBIDDEN', 'Access denied');
    return this.service.staffOptions(p);
  }

  @Post('patients/:id/visits') async startVisit(@Req() req: AuthRequest, @Param('id', new ParseUUIDPipe()) id: string, @Body() body: Record<string, unknown>) {
    return this.service.startVisit(requireHospital(req, 'visits.start'), id, body, req);
  }
  @Get('visits/:id') async visit(@Req() req: AuthRequest, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.service.visitView(requireHospital(req, 'visits.read'), id, req);
  }
  @Patch('visits/:id') async editVisit(@Req() req: AuthRequest, @Param('id', new ParseUUIDPipe()) id: string, @Body() body: Record<string, unknown>) {
    return this.service.updateVisit(requireHospital(req), id, body, req);
  }
  @Post('visits/:id/prescriptions') async addPrescription(@Req() req: AuthRequest, @Param('id', new ParseUUIDPipe()) id: string, @Body() body: Record<string, unknown>) {
    return this.service.addPrescription(requireHospital(req, 'prescriptions.manage'), id, body, req);
  }
  @Patch('prescriptions/:id') async editPrescription(@Req() req: AuthRequest, @Param('id', new ParseUUIDPipe()) id: string, @Body() body: Record<string, unknown>) {
    return this.service.updatePrescription(requireHospital(req, 'prescriptions.manage'), id, body, req);
  }
  @Post('visits/:id/treatments') async addTreatment(@Req() req: AuthRequest, @Param('id', new ParseUUIDPipe()) id: string, @Body() body: Record<string, unknown>) {
    return this.service.addTreatment(requireHospital(req, 'treatments.record'), id, body, req);
  }
  @Patch('treatments/:id') async voidTreatment(@Req() req: AuthRequest, @Param('id', new ParseUUIDPipe()) id: string, @Body() body: Record<string, unknown>) {
    return this.service.voidTreatment(requireHospital(req, 'treatments.record'), id, body, req);
  }
  @Post('visits/:id/lab-tests') async orderLab(@Req() req: AuthRequest, @Param('id', new ParseUUIDPipe()) id: string, @Body() body: Record<string, unknown>) {
    return this.service.orderLab(requireHospital(req, 'labs.order'), id, body, req);
  }
  @Patch('lab-tests/:id/result') async labResult(@Req() req: AuthRequest, @Param('id', new ParseUUIDPipe()) id: string, @Body() body: Record<string, unknown>) {
    return this.service.saveLabResult(requireHospital(req, 'labs.result'), id, body, req);
  }
  @Post('visits/:id/documents') async uploadDoc(@Req() req: AuthRequest, @Param('id', new ParseUUIDPipe()) id: string, @Body() body: Record<string, unknown>) {
    return this.service.uploadDocument(requireHospital(req, 'documents.upload'), id, body, req);
  }
  @Patch('documents/:id') async editDoc(@Req() req: AuthRequest, @Param('id', new ParseUUIDPipe()) id: string, @Body() body: Record<string, unknown>) {
    return this.service.updateDocument(requireHospital(req, 'documents.edit'), id, body, req);
  }
  @Get('documents/:id/file') async docFile(@Req() req: AuthRequest, @Param('id', new ParseUUIDPipe()) id: string, @Res() res: Response) {
    return this.service.documentFile(requireHospital(req, 'visits.read'), id, res);
  }

  @Get('staff') async staff(@Req() req: AuthRequest) { return this.service.listStaff(requireHospital(req, 'staff.manage')); }
  @Post('staff') async createStaff(@Req() req: AuthRequest, @Body() body: Record<string, unknown>) {
    return this.service.createStaff(requireHospital(req, 'staff.manage'), body, req);
  }
  @Patch('staff/:id') async editStaff(@Req() req: AuthRequest, @Param('id', new ParseUUIDPipe()) id: string, @Body() body: Record<string, unknown>) {
    return this.service.updateStaff(requireHospital(req, 'staff.manage'), id, body, req);
  }

  @Get('roles') async roles(@Req() req: AuthRequest) { return this.service.listRoles(requireHospital(req, 'roles.manage')); }
  @Post('roles') async createRole(@Req() req: AuthRequest, @Body() body: Record<string, unknown>) {
    return this.service.createRole(requireHospital(req, 'roles.manage'), body, req);
  }
  @Get('roles/:id') async role(@Req() req: AuthRequest, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.service.getRole(requireHospital(req, 'roles.manage'), id);
  }
  @Patch('roles/:id') async editRole(@Req() req: AuthRequest, @Param('id', new ParseUUIDPipe()) id: string, @Body() body: Record<string, unknown>) {
    return this.service.updateRole(requireHospital(req, 'roles.manage'), id, body, req);
  }
  @Post('roles/:id/delete') async deleteRole(@Req() req: AuthRequest, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.service.deleteRole(requireHospital(req, 'roles.manage'), id, req);
  }

  @Get('activity') async activity(@Req() req: AuthRequest) { return this.service.activity(requireHospital(req, 'activity.see')); }

  @Get('appointments') async appointments(@Req() req: AuthRequest, @Query('date') date?: string, @Query('doctorId') doctorId?: string) {
    return this.service.appointments(requireHospital(req, 'appointments.see'), date, doctorId || undefined);
  }
  @Post('patients/:id/appointments') async bookAppointment(@Req() req: AuthRequest, @Param('id', new ParseUUIDPipe()) id: string, @Body() body: Record<string, unknown>) {
    return this.service.bookAppointment(requireHospital(req, 'appointments.book'), id, body, req);
  }
  @Patch('appointments/:id/status') async appointmentStatus(@Req() req: AuthRequest, @Param('id', new ParseUUIDPipe()) id: string, @Body() body: Record<string, unknown>) {
    return this.service.setAppointmentStatus(requireHospital(req, 'appointments.book'), id, body, req);
  }
}
