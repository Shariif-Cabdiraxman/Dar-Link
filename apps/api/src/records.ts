import { Database } from './database';
import { failure } from './errors';

export const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const VISIT_TYPE_LABELS: Record<string, string> = { OUTPATIENT: 'Outpatient', EMERGENCY: 'Emergency', INPATIENT: 'Inpatient', FOLLOW_UP: 'Follow-up' };
export const VISIT_STATUS_LABELS: Record<string, string> = { OPEN: 'Open', COMPLETED: 'Completed' };
export const ALERT_TYPE_LABELS: Record<string, string> = { ALLERGY: 'Allergy', CONDITION: 'Long-term condition' };
export const TREATMENT_TYPE_LABELS: Record<string, string> = { MEDICINE: 'Medicine', INJECTION: 'Injection', BANDAGE: 'Bandage', VACCINE: 'Vaccine', SURGERY: 'Surgery' };
export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export function toDateStr(d: Date | null | undefined): string | null {
  if (!d) return null;
  return d.toISOString().slice(0, 10);
}

export function prettyDate(d: Date | string | null | undefined): string | null {
  if (!d) return null;
  const date = typeof d === 'string' ? new Date(d.length <= 10 ? `${d}T00:00:00.000Z` : d) : d;
  return `${String(date.getUTCDate()).padStart(2, '0')} ${MONTHS_SHORT[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

export function ageFromDob(dob: Date, today = new Date()): number {
  let age = today.getFullYear() - dob.getUTCFullYear();
  const month = today.getMonth() - dob.getUTCMonth();
  if (month < 0 || (month === 0 && today.getDate() < dob.getUTCDate())) age -= 1;
  return Math.max(0, age);
}

export async function loadPatientRecord(db: Database, id: string) {
  const p = await db.patient.findUnique({
    where: { id },
    include: {
      registeredByHospital: { select: { id: true, name: true } },
      allergies: { orderBy: { createdAt: 'asc' } },
      visits: {
        orderBy: { createdAt: 'desc' },
        include: {
          prescriptions: { orderBy: { createdAt: 'asc' } },
          treatments: { orderBy: { givenAt: 'asc' } },
          labTests: { orderBy: { orderedAt: 'asc' } },
          documents: { orderBy: { uploadedAt: 'asc' } },
          changes: { orderBy: { at: 'desc' } }
        }
      }
    }
  });
  if (!p) throw failure(404, 'NOT_FOUND', 'Patient not found');

  const userIds = new Set<string>([p.registeredById]);
  const hospitalIds = new Set<string>([p.registeredByHospitalId]);
  for (const a of p.allergies) {
    userIds.add(a.recordedById);
    if (a.endedById) userIds.add(a.endedById);
    hospitalIds.add(a.hospitalId);
  }
  for (const v of p.visits) {
    userIds.add(v.createdById);
    if (v.doctorId) userIds.add(v.doctorId);
    if (v.completedById) userIds.add(v.completedById);
    hospitalIds.add(v.hospitalId);
    for (const x of v.prescriptions) { userIds.add(x.prescribedById); if (x.stoppedById) userIds.add(x.stoppedById); }
    for (const x of v.treatments) { userIds.add(x.givenById); if (x.voidedById) userIds.add(x.voidedById); }
    for (const x of v.labTests) { userIds.add(x.orderedById); if (x.resultedById) userIds.add(x.resultedById); }
    for (const x of v.documents) { userIds.add(x.uploadedById); if (x.removedById) userIds.add(x.removedById); if (x.renamedById) userIds.add(x.renamedById); }
    for (const x of v.changes) userIds.add(x.userId);
  }
  const [users, hospitals] = await Promise.all([
    db.user.findMany({ where: { id: { in: [...userIds] } }, select: { id: true, name: true, specialisation: true } }),
    db.hospital.findMany({ where: { id: { in: [...hospitalIds] } }, select: { id: true, name: true } })
  ]);
  const userMap = new Map(users.map((u) => [u.id, u]));
  const hospitalMap = new Map(hospitals.map((h) => [h.id, h.name]));
  const userName = (uid: string | null | undefined) => (uid ? userMap.get(uid)?.name ?? 'Unknown' : null);
  const hospitalName = (hid: string) => hospitalMap.get(hid) ?? 'Unknown hospital';

  const chronological = [...p.visits].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const sequence = new Map(chronological.map((v, i) => [v.id, i + 1]));

  const alerts = p.allergies.map((a) => ({
    id: a.id, type: a.type, text: a.text, active: a.active, previousText: a.previousText,
    hospitalId: a.hospitalId, hospitalName: hospitalName(a.hospitalId),
    recordedById: a.recordedById, recordedByName: userName(a.recordedById) ?? 'Unknown',
    createdAt: a.createdAt.toISOString(), endedAt: a.endedAt?.toISOString() ?? null, endedByName: userName(a.endedById)
  }));

  const visits = p.visits.map((v) => {
    const doctor = v.doctorId ? userMap.get(v.doctorId) : null;
    return {
      id: v.id, sequence: sequence.get(v.id) ?? 0, hospitalId: v.hospitalId, hospitalName: hospitalName(v.hospitalId),
      type: v.type, typeLabel: VISIT_TYPE_LABELS[v.type], status: v.status, statusLabel: VISIT_STATUS_LABELS[v.status],
      doctorId: v.doctorId, doctorName: doctor?.name ?? null, doctorSpecialisation: doctor?.specialisation ?? null,
      createdById: v.createdById, recordedByName: userName(v.createdById) ?? 'Unknown',
      createdAt: v.createdAt.toISOString(), completedAt: v.completedAt?.toISOString() ?? null, completedByName: userName(v.completedById),
      reason: v.reason,
      vitals: { temperature: v.temperature, systolic: v.systolic, diastolic: v.diastolic, pulse: v.pulse, oxygen: v.oxygen, weight: v.weight, height: v.height },
      examinationNotes: v.examinationNotes, diagnosis: v.diagnosis, treatmentPlan: v.treatmentPlan,
      followUpDate: toDateStr(v.followUpDate),
      prescriptions: v.prescriptions.map((x) => ({
        id: x.id, medicine: x.medicine, dose: x.dose, frequency: x.frequency, days: x.days, instructions: x.instructions,
        prescribedByName: userName(x.prescribedById), createdAt: x.createdAt.toISOString(), stoppedAt: x.stoppedAt?.toISOString() ?? null,
        stoppedByName: userName(x.stoppedById), stopReason: x.stopReason
      })),
      treatments: v.treatments.map((x) => ({
        id: x.id, type: x.type, typeLabel: TREATMENT_TYPE_LABELS[x.type], name: x.name, dose: x.dose, notes: x.notes,
        givenAt: x.givenAt.toISOString(), givenByName: userName(x.givenById), givenById: x.givenById,
        voidedAt: x.voidedAt?.toISOString() ?? null, voidedByName: userName(x.voidedById), voidReason: x.voidReason
      })),
      labTests: v.labTests.map((x) => ({
        id: x.id, name: x.name, status: x.status, result: x.result, unit: x.unit, normalRange: x.normalRange, abnormal: x.abnormal,
        orderedAt: x.orderedAt.toISOString(), orderedByName: userName(x.orderedById),
        resultedAt: x.resultedAt?.toISOString() ?? null, resultedByName: userName(x.resultedById)
      })),
      documents: v.documents.map((x) => ({
        id: x.id, name: x.name, fileName: x.fileName, mimeType: x.mimeType, size: x.size,
        uploadedAt: x.uploadedAt.toISOString(), uploadedByName: userName(x.uploadedById),
        removedAt: x.removedAt?.toISOString() ?? null, removedByName: userName(x.removedById), removedReason: x.removedReason,
        renamedAt: x.renamedAt?.toISOString() ?? null, renamedByName: userName(x.renamedById)
      })),
      changes: v.changes.map((c) => ({ id: c.id, at: c.at.toISOString(), field: c.field, oldValue: c.oldValue, newValue: c.newValue, userName: userName(c.userId) }))
    };
  });

  const currentMedicines = p.visits.flatMap((v) => v.prescriptions.filter((x) => !x.stoppedAt).map((x) => ({
    id: x.id, visitId: v.id, medicine: x.medicine, dose: x.dose, frequency: x.frequency, instructions: x.instructions, days: x.days,
    hospitalId: v.hospitalId, hospitalName: hospitalName(v.hospitalId), prescribedByName: userName(x.prescribedById), createdAt: x.createdAt.toISOString()
  }))).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return {
    patient: {
      id: p.id, patientNumber: p.patientNumber, fullName: p.fullName, motherName: p.motherName,
      dateOfBirth: toDateStr(p.dateOfBirth), age: ageFromDob(p.dateOfBirth), gender: p.gender, bloodGroup: p.bloodGroup,
      nationalId: p.nationalId, phone: p.phone, city: p.city, address: p.address,
      emergencyContactName: p.emergencyContactName, emergencyContactPhone: p.emergencyContactPhone,
      registeredByHospitalId: p.registeredByHospitalId, registeredByHospitalName: p.registeredByHospital.name,
      registeredById: p.registeredById, registeredByName: userName(p.registeredById), registeredAt: p.createdAt.toISOString()
    },
    alerts, currentMedicines, visits
  };
}

export type PatientRecord = Awaited<ReturnType<typeof loadPatientRecord>>;
