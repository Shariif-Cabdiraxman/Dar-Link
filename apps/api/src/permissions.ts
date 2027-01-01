export type PermissionDef = {
  key: string;
  group: string;
  label: string;
  description: string;
  requires: string[];
};

export const PERMISSIONS: PermissionDef[] = [
  { key: 'patients.find', group: 'Patients', label: 'Find patients', description: "See this hospital's patients, and find others by full name and mother's name. Includes contact details, allergies and conditions.", requires: [] },
  { key: 'patients.register', group: 'Patients', label: 'Register patients', description: 'Create a new patient record. Needs: Find patients.', requires: ['patients.find'] },
  { key: 'patients.edit', group: 'Patients', label: 'Edit patient details', description: 'Only patients this hospital registered. Needs: Find patients.', requires: ['patients.find'] },
  { key: 'allergies.manage', group: 'Patients', label: 'Add and edit allergies and conditions', description: 'Shown as warnings at every hospital. Needs: Find patients.', requires: ['patients.find'] },

  { key: 'visits.read', group: 'Visits and medical records', label: 'Read medical history', description: 'Open visits, diagnoses, medicines, results and documents from all hospitals. Needs: Find patients.', requires: ['patients.find'] },
  { key: 'visits.start', group: 'Visits and medical records', label: 'Start visits', description: 'Record the reason for the visit and vital signs. Needs: Find patients.', requires: ['patients.find'] },
  { key: 'visits.edit', group: 'Visits and medical records', label: 'Edit open visits', description: 'Change the reason, doctor and vital signs. Needs: Read medical history.', requires: ['visits.read'] },
  { key: 'visits.diagnose', group: 'Visits and medical records', label: 'Diagnose and complete visits', description: 'Write the diagnosis and plan, and correct completed visits. Needs: Edit open visits.', requires: ['visits.edit'] },
  { key: 'prescriptions.manage', group: 'Visits and medical records', label: 'Prescribe medicines', description: 'Add, change and stop prescriptions. Needs: Read medical history.', requires: ['visits.read'] },
  { key: 'treatments.record', group: 'Visits and medical records', label: 'Record treatments given', description: 'Record medicines and procedures given, and be named as the person who gave them. Needs: Read medical history.', requires: ['visits.read'] },
  { key: 'labs.order', group: 'Visits and medical records', label: 'Order lab tests', description: 'Request a test during a visit. Needs: Read medical history.', requires: ['visits.read'] },
  { key: 'labs.result', group: 'Visits and medical records', label: 'Enter lab results', description: 'Enter and correct results. Needs: Read medical history.', requires: ['visits.read'] },
  { key: 'documents.upload', group: 'Visits and medical records', label: 'Upload documents', description: 'Add scans, images and PDFs to a visit. Needs: Read medical history.', requires: ['visits.read'] },
  { key: 'documents.edit', group: 'Visits and medical records', label: 'Edit and remove documents', description: 'Rename documents or remove wrong uploads. Needs: Read medical history.', requires: ['visits.read'] },

  { key: 'appointments.see', group: 'Appointments', label: 'See appointments', description: 'View the appointment list and the appointments still expected today.', requires: [] },
  { key: 'appointments.book', group: 'Appointments', label: 'Book appointments', description: 'Book, cancel and mark appointments as no-show. Needs: See appointments.', requires: ['appointments.see'] },

  { key: 'staff.manage', group: 'Administration', label: 'Register and edit staff accounts', description: 'Create staff accounts and change their details and access.', requires: [] },
  { key: 'roles.manage', group: 'Administration', label: 'Create and edit roles', description: 'Create roles and choose what each role can see and do.', requires: [] },
  { key: 'activity.see', group: 'Administration', label: 'See the activity log', description: 'See who opened or changed what at this hospital.', requires: [] }
];

export const ALL_PERMISSION_KEYS = PERMISSIONS.map((p) => p.key);

export function expandPermissions(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const set = new Set<string>();
  for (const item of input) {
    if (typeof item !== 'string') continue;
    const def = PERMISSIONS.find((p) => p.key === item);
    if (!def) continue;
    set.add(def.key);
    for (const req of def.requires) set.add(req);
  }
  return PERMISSIONS.filter((p) => set.has(p.key)).map((p) => p.key);
}

export function standardRolePermissions() {
  // Standard role sets match the report's Roles screen: Doctor 17/19, Hospital admin 15/19, Nurse 14/19, Staff 13/19.
  const clinicalAll = ALL_PERMISSION_KEYS.filter((k) => !['staff.manage', 'roles.manage'].includes(k));
  return {
    Doctor: clinicalAll,
    'Hospital admin': ['patients.find', 'patients.register', 'patients.edit', 'allergies.manage', 'visits.read', 'visits.start', 'visits.edit', 'labs.result', 'documents.upload', 'documents.edit', 'appointments.see', 'appointments.book', 'staff.manage', 'roles.manage', 'activity.see'],
    Nurse: ALL_PERMISSION_KEYS.filter((k) => !['visits.diagnose', 'prescriptions.manage', 'staff.manage', 'roles.manage', 'activity.see'].includes(k)),
    Staff: ALL_PERMISSION_KEYS.filter((k) => !['visits.diagnose', 'prescriptions.manage', 'treatments.record', 'staff.manage', 'roles.manage', 'activity.see'].includes(k))
  };
}

export const PLAN_LIMITS: Record<string, number | null> = { TRIAL: 10, BASIC: 50, PREMIUM: null };
export const PLAN_LABELS: Record<string, string> = { TRIAL: 'Trial, 10 accounts', BASIC: 'Basic, 50 accounts', PREMIUM: 'Premium, unlimited' };
