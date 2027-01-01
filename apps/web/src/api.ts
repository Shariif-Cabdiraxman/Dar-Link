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

export class ApiError extends Error {
  status: number;
  code: string;
  details: Record<string, unknown> | undefined;
  constructor(status: number, code: string, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/** All API calls go through the Vite proxy at /api so cookies stay first-party. */
const BASE = '/api';

type RequestOptions = { method?: string; body?: unknown; headers?: Record<string, string> };

async function raw<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, headers = {} } = options;
  let response: Response;
  try {
    response = await fetch(BASE + path, {
      method,
      credentials: 'same-origin',
      headers: { Accept: 'application/json', ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Cannot reach the DaryeelLink server. Check that it is running and try again.');
  }
  if (response.status === 204) return undefined as T;
  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try { payload = JSON.parse(text); } catch { payload = null; }
  }
  if (!response.ok) {
    const error = (payload as { error?: { code?: string; message?: string; details?: Record<string, unknown> } } | null)?.error;
    if (response.status === 401 && !path.startsWith('/auth/me') && !path.startsWith('/auth/login')) {
      window.dispatchEvent(new Event('dl:unauthenticated'));
    }
    throw new ApiError(response.status, error?.code || 'REQUEST_FAILED', error?.message || `Request failed (${response.status})`, error?.details);
  }
  return payload as T;
}

export function currentUser(): Promise<Principal> {
  return raw<Principal>('/auth/me', { method: 'GET' });
}

export function api<T>(path: string): Promise<T> {
  return raw<T>(path, { method: 'GET' });
}

export async function apiBlob(path: string): Promise<Blob> {
  const response = await fetch(BASE + path, { credentials: 'same-origin' });
  if (!response.ok) throw new ApiError(response.status, 'REQUEST_FAILED', 'The file could not be loaded');
  return response.blob();
}

let csrfToken: string | null = null;
async function getCsrf(force = false): Promise<string> {
  if (!csrfToken || force) {
    const result = await raw<{ token: string }>('/auth/csrf', { method: 'GET' });
    csrfToken = result.token;
  }
  return csrfToken;
}

export async function mutate<T>(path: string, method: string, body?: unknown): Promise<T> {
  const token = await getCsrf();
  try {
    return await raw<T>(path, { method, body, headers: { 'X-CSRF-Token': token } });
  } catch (error) {
    if (error instanceof ApiError && error.code === 'CSRF_INVALID') {
      const fresh = await getCsrf(true);
      return raw<T>(path, { method, body, headers: { 'X-CSRF-Token': fresh } });
    }
    throw error;
  }
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return 'Something went wrong. Please try again.';
}

export type DemoAccount = { name: string; role: string; email: string; password: string };
export type DemoGroup = { label: string; subtitle: string; accounts: DemoAccount[] };
export function fetchDemoAccounts() {
  return raw<{ enabled: boolean; groups: DemoGroup[] }>('/auth/demo-accounts', { method: 'GET' });
}

// ------------------------------------------------------------------ API types
export type HospitalListRow = {
  id: string; name: string; code: string; city: string; active: boolean; plan: 'TRIAL' | 'BASIC' | 'PREMIUM';
  status: 'Active' | 'Suspended' | 'Expired'; subscriptionEnds: string | null; accounts: number; patients: number; visits: number;
};

export type AlertRow = {
  id: string; type: 'ALLERGY' | 'CONDITION'; text: string; active: boolean; previousText: string | null;
  hospitalId: string; hospitalName: string; recordedById: string; recordedByName: string; createdAt: string;
  endedAt: string | null; endedByName: string | null;
};

export type RxRow = {
  id: string; medicine: string; dose: string; frequency: string; days: number | null; instructions: string | null;
  prescribedByName: string | null; createdAt: string; stoppedAt: string | null; stoppedByName: string | null; stopReason: string | null;
};

export type TreatmentRow = {
  id: string; type: string; typeLabel: string; name: string; dose: string | null; notes: string | null;
  givenAt: string; givenByName: string | null; givenById: string; voidedAt: string | null; voidedByName: string | null; voidReason: string | null;
};

export type LabRow = {
  id: string; name: string; status: 'ORDERED' | 'COMPLETED'; result: string | null; unit: string | null; normalRange: string | null;
  abnormal: boolean; orderedAt: string; orderedByName: string | null; resultedAt: string | null; resultedByName: string | null;
};

export type DocumentRow = {
  id: string; name: string; fileName: string; mimeType: string; size: number; uploadedAt: string; uploadedByName: string | null;
  removedAt: string | null; removedByName: string | null; removedReason: string | null; renamedAt: string | null; renamedByName: string | null;
};

export type VisitChangeRow = { id: string; at: string; field: string; oldValue: string | null; newValue: string | null; userName: string | null };

export type VisitRow = {
  id: string; sequence: number; hospitalId: string; hospitalName: string;
  type: string; typeLabel: string; status: 'OPEN' | 'COMPLETED'; statusLabel: string;
  doctorId: string | null; doctorName: string | null; doctorSpecialisation: string | null;
  createdById: string; recordedByName: string; createdAt: string; completedAt: string | null; completedByName: string | null;
  reason: string;
  vitals: { temperature: number | null; systolic: number | null; diastolic: number | null; pulse: number | null; oxygen: number | null; weight: number | null; height: number | null };
  examinationNotes: string | null; diagnosis: string | null; treatmentPlan: string | null; followUpDate: string | null;
  prescriptions: RxRow[]; treatments: TreatmentRow[]; labTests: LabRow[]; documents: DocumentRow[]; changes: VisitChangeRow[];
};

export type CurrentMedicine = {
  id: string; visitId: string; medicine: string; dose: string; frequency: string; instructions: string | null; days: number | null;
  hospitalId: string; hospitalName: string; prescribedByName: string | null; createdAt: string;
};

export type PatientRow = {
  id: string; patientNumber: string; fullName: string; motherName: string; dateOfBirth: string; age: number; gender: 'MALE' | 'FEMALE';
  bloodGroup: string | null; nationalId: string | null; phone: string | null; city: string | null; address: string | null;
  emergencyContactName: string | null; emergencyContactPhone: string | null;
  registeredByHospitalId: string; registeredByHospitalName: string; registeredById: string; registeredByName: string | null; registeredAt: string;
};

export type PatientCapabilities = {
  canEditDetails: boolean; canManageAlerts: boolean; canReadHistory: boolean; canStartVisit: boolean;
  canBookAppointment: boolean; canSeeAppointments: boolean; canPrescribe: boolean; canRecordTreatment: boolean;
  canOrderLab: boolean; canEnterLabResult: boolean; canUploadDocs: boolean; canEditDocs: boolean;
};

export type PatientRecord = {
  patient: PatientRow; alerts: AlertRow[]; currentMedicines: CurrentMedicine[]; visits: VisitRow[];
  capabilities: PatientCapabilities; editableAlertIds: string[]; readOnly?: boolean;
};

export type DuplicateCandidate = { id: string; fullName: string; patientNumber: string; dateOfBirth: string; gender: string; motherName: string; registeredBy: string };

export type VisitCapabilities = {
  ownHospital: boolean; canEditOpen: boolean; canDiagnose: boolean; canPrescribe: boolean; canRecordTreatment: boolean;
  canOrderLab: boolean; canEnterLabResult: boolean; canUploadDocs: boolean; canEditDocs: boolean; canComplete: boolean;
};

export type VisitDetail = {
  visit: VisitRow;
  patient: { id: string; fullName: string; patientNumber: string; dateOfBirth: string; age: number; gender: string; bloodGroup: string | null; alerts: AlertRow[] };
  capabilities: VisitCapabilities;
};

export type AppointmentRow = {
  id: string; time: string; patientId: string; patientName: string; phone: string | null; reason: string;
  doctorId: string; doctorName: string; status: 'SCHEDULED' | 'ARRIVED' | 'CANCELLED' | 'NO_SHOW';
};

export type StaffRow = {
  id: string; name: string; email: string; roleId: string | null; roleName: string; isDoctor: boolean;
  specialisation: string | null; jobTitle: string | null; phone: string | null; licenseNumber: string | null;
  active: boolean; lastSignInAt: string | null;
};

export type RoleRow = {
  id: string; name: string; description: string | null; isStandard: boolean; isDoctor: boolean;
  permissions: string[]; permissionCount: number; people: number;
};

export type ActivityRow = {
  id: string; at: string; actorName: string; actorType: string; organisation: string; activity: string;
  fieldsChanged: string | null; ipAddress: string;
};

export type HospitalDashboard = {
  date: string;
  stats: { openVisits: number; visitsToday: number; ourPatients: number; activeDoctors: number };
  openVisits: { id: string; patientId: string; patientName: string; arrivedAt: string; type: string; typeLabel: string; reason: string; doctorId: string | null; doctorName: string | null }[];
  expectedAppointments: { id: string; time: string; patientId: string; patientName: string; reason: string; doctorName: string }[];
};

export type PlatformDashboard = {
  stats: { activeHospitals: number; doctors: number; patients: number; visitsThisMonth: number };
  needsAttention: { id: string; name: string; city: string; issue: string; tone: string }[];
  visitsByHospital: { id: string; name: string; city: string; visits: number }[];
};

export type PatientSearchResult = { mode: string; rows: { id: string; patientNumber: string; fullName: string; dateOfBirth: string; gender: string; phone: string | null; registeredBy: string; lastVisit: string | null }[] };

export type HospitalDetail = {
  id: string; name: string; code: string; city: string; phone: string; email: string | null; address: string | null;
  plan: 'TRIAL' | 'BASIC' | 'PREMIUM'; planLabel: string; subscriptionEnds: string | null; active: boolean; status: string;
  stats: { accounts: number; doctors: number; patients: number; visitsThisMonth: number };
  administrators: { id: string; name: string; email: string; lastSignInAt: string | null }[];
};

export type SearchAccountRow = { id: string; name: string; country: string; phone: string; email: string | null; address: string | null; active: boolean; people: number; lastSignInAt: string | null };

export type SearchAccountDetail = Omit<SearchAccountRow, 'people' | 'lastSignInAt'> & {
  people: { id: string; name: string; email: string; active: boolean; lastSignInAt: string | null; mustChangePassword: boolean }[];
};

export type StaffList = { subtitle: string; activeCount: number; doctorsCount: number; plan: string | null; limit: number | null; rows: StaffRow[] };

export type DoctorOption = { id: string; name: string; specialisation: string | null };
export type StaffOption = { id: string; name: string; roleName: string };

export type AppointmentsResponse = { date: string; rows: AppointmentRow[] };

export type RoleDetail = { id: string; name: string; description: string | null; isStandard: boolean; isDoctor: boolean; permissions: string[]; people: number };

export type SearchFindRow = { id: string; fullName: string; patientNumber: string; dateOfBirth: string; gender: string; motherName: string; registeredBy: string };

