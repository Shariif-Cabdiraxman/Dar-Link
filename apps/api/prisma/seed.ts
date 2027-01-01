/* eslint-disable no-console */
import { AppointmentStatus, Gender, LabStatus, PrismaClient, TreatmentType, VisitType } from '@prisma/client';
import * as argon2 from 'argon2';
import { ALL_PERMISSION_KEYS, standardRolePermissions } from '../src/permissions';

const db = new PrismaClient();
const DEMO_PASSWORD = 'Demo1234';

const ROLE_DESCRIPTIONS: Record<string, string> = {
  Doctor: 'Diagnoses and treats patients.',
  Nurse: 'Registers patients and records care given.',
  Staff: 'Reception and laboratory work.',
  'Hospital admin': 'Manages the hospital, its staff and its roles.'
};

/** Local-time date builder so seeded times match the screenshots on this machine. */
function at(y: number, m: number, d: number, h = 9, min = 0): Date {
  return new Date(y, m - 1, d, h, min, 0, 0);
}
function dob(y: number, m: number, d: number): Date {
  return new Date(Date.UTC(y, m - 1, d));
}
function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60000);
}

async function wipe() {
  await db.auditLog.deleteMany();
  await db.session.deleteMany();
  await db.document.deleteMany();
  await db.labTest.deleteMany();
  await db.treatmentGiven.deleteMany();
  await db.prescription.deleteMany();
  await db.visitChange.deleteMany();
  await db.appointment.deleteMany();
  await db.visit.deleteMany();
  await db.allergyCondition.deleteMany();
  await db.patient.deleteMany();
  await db.user.deleteMany();
  await db.role.deleteMany();
  await db.searchAccount.deleteMany();
  await db.hospital.deleteMany();
}

type HospKey = 'T' | 'S';
type DxKey =
  | 'malaria' | 'diabetes' | 'osteoarthritisKnee' | 'osteoarthritis' | 'urti' | 'gastroenteritis' | 'uti'
  | 'hypertension' | 'pepticUlcer' | 'gastritis' | 'lowBackPain' | 'anaemia' | 'asthma' | 'migraine'
  | 'skinInfection' | 'typhoid' | 'chestInfection';

const STD_VITALS = { temperature: 37.1, systolic: 122, diastolic: 78, pulse: 78, oxygen: 98 };

type RxInput = { medicine: string; dose: string; frequency: string; days?: number | null; instructions?: string | null };
type LabInput = { name: string; result: string; unit?: string | null; normalRange?: string | null; abnormal?: boolean };
type TreatmentInput = { type: TreatmentType; name: string; dose?: string | null; notes?: string | null; givenBy?: string; minutesAfter?: number };
type Vitals = { temperature?: number; systolic?: number; diastolic?: number; pulse?: number; oxygen?: number; weight?: number; height?: number };
type Dx = { diagnosis: string; plan: string; rx: RxInput[]; labs: LabInput[]; vitals: Vitals };

const DX: Record<DxKey, Dx> = {
  malaria: {
    diagnosis: 'Malaria, uncomplicated',
    plan: 'Antimalarial course, fluids and rest. Return if fever persists.',
    rx: [{ medicine: 'Artemether/lumefantrine', dose: '80/480 mg', frequency: 'Twice a day', days: 3, instructions: 'Take with food' }],
    labs: [{ name: 'Malaria rapid test', result: 'Positive', normalRange: 'Negative', abnormal: true }],
    vitals: { temperature: 37.9, systolic: 126, diastolic: 74, pulse: 81, oxygen: 99 }
  },
  diabetes: {
    diagnosis: 'Type 2 diabetes',
    plan: 'Diet advice, home glucose checks and monthly review.',
    rx: [{ medicine: 'Metformin', dose: '500 mg', frequency: 'Twice a day', days: null, instructions: 'Take with food' }],
    labs: [{ name: 'HbA1c', result: '8.4', unit: '%', normalRange: 'Below 5.7%', abnormal: true }],
    vitals: { temperature: 37.9, systolic: 144, diastolic: 86, pulse: 79, oxygen: 98 }
  },
  osteoarthritisKnee: {
    diagnosis: 'Osteoarthritis of the knee',
    plan: 'Paracetamol when needed, gentle exercise and weight loss.',
    rx: [{ medicine: 'Paracetamol', dose: '500 mg', frequency: 'When needed', days: 14 }],
    labs: [],
    vitals: { temperature: 36.7, systolic: 138, diastolic: 84, pulse: 74, oxygen: 97 }
  },
  osteoarthritis: {
    diagnosis: 'Osteoarthritis',
    plan: 'Paracetamol when needed, gentle exercise and weight loss.',
    rx: [{ medicine: 'Paracetamol', dose: '500 mg', frequency: 'When needed', days: 14 }],
    labs: [],
    vitals: { temperature: 36.8, systolic: 134, diastolic: 82, pulse: 76, oxygen: 97 }
  },
  urti: {
    diagnosis: 'Acute upper respiratory infection',
    plan: 'Rest, plenty of fluids and paracetamol for fever.',
    rx: [{ medicine: 'Paracetamol', dose: '500 mg', frequency: 'When needed', days: 5 }],
    labs: [],
    vitals: { temperature: 37.6, systolic: 118, diastolic: 74, pulse: 84, oxygen: 98 }
  },
  gastroenteritis: {
    diagnosis: 'Gastroenteritis',
    plan: 'Oral rehydration and fluids.',
    rx: [{ medicine: 'Oral rehydration salts', dose: 'One sachet', frequency: 'After each loose stool', days: 3 }],
    labs: [],
    vitals: { temperature: 37.2, systolic: 112, diastolic: 70, pulse: 92, oxygen: 98 }
  },
  uti: {
    diagnosis: 'Urinary tract infection',
    plan: 'Antibiotics, plenty of water and return if fever starts.',
    rx: [{ medicine: 'Nitrofurantoin', dose: '100 mg', frequency: 'Twice a day', days: 5 }],
    labs: [{ name: 'Urine dipstick', result: 'Positive for nitrites and leucocytes', normalRange: 'Negative', abnormal: true }],
    vitals: { temperature: 37.4, systolic: 120, diastolic: 76, pulse: 84, oxygen: 99 }
  },
  hypertension: {
    diagnosis: 'Hypertension',
    plan: 'Reduce salt, walk daily and take amlodipine every morning.',
    rx: [{ medicine: 'Amlodipine', dose: '5 mg', frequency: 'Once a day', days: null, instructions: 'Take in the morning' }],
    labs: [],
    vitals: { temperature: 36.9, systolic: 148, diastolic: 92, pulse: 78, oxygen: 98 }
  },
  pepticUlcer: {
    diagnosis: 'Peptic ulcer disease',
    plan: 'Omeprazole before breakfast and avoid spicy food.',
    rx: [{ medicine: 'Omeprazole', dose: '20 mg', frequency: 'Once a day', days: 28 }],
    labs: [],
    vitals: { temperature: 36.8, systolic: 124, diastolic: 78, pulse: 76, oxygen: 98 }
  },
  gastritis: {
    diagnosis: 'Gastritis',
    plan: 'Omeprazole before breakfast and avoid spicy food and NSAIDs.',
    rx: [{ medicine: 'Omeprazole', dose: '20 mg', frequency: 'Once a day', days: 14 }],
    labs: [],
    vitals: { temperature: 36.8, systolic: 122, diastolic: 80, pulse: 74, oxygen: 98 }
  },
  lowBackPain: {
    diagnosis: 'Low back pain',
    plan: 'Paracetamol or ibuprofen, avoid heavy lifting and gentle stretching.',
    rx: [{ medicine: 'Ibuprofen', dose: '400 mg', frequency: 'Three times a day', days: 5 }],
    labs: [],
    vitals: { temperature: 36.9, systolic: 130, diastolic: 82, pulse: 76, oxygen: 98 }
  },
  anaemia: {
    diagnosis: 'Iron-deficiency anaemia',
    plan: 'Ferrous sulphate with vitamin C and repeat haemoglobin in one month.',
    rx: [{ medicine: 'Ferrous sulphate', dose: '200 mg', frequency: 'Twice a day', days: 30 }],
    labs: [{ name: 'Haemoglobin', result: '9.8', unit: 'g/dL', normalRange: '12.0 to 15.0 g/dL', abnormal: true }],
    vitals: { temperature: 36.8, systolic: 116, diastolic: 72, pulse: 88, oxygen: 98 }
  },
  asthma: {
    diagnosis: 'Bronchial asthma',
    plan: 'Use the inhaler when needed, avoid dust and return if breathing gets worse.',
    rx: [{ medicine: 'Salbutamol inhaler', dose: '100 mcg', frequency: 'When needed', days: 30 }],
    labs: [],
    vitals: { temperature: 36.9, systolic: 120, diastolic: 76, pulse: 88, oxygen: 96 }
  },
  migraine: {
    diagnosis: 'Migraine',
    plan: 'Rest in a dark room and take paracetamol at the start of a headache.',
    rx: [{ medicine: 'Paracetamol', dose: '500 mg', frequency: 'When needed', days: 5 }],
    labs: [],
    vitals: { temperature: 36.8, systolic: 118, diastolic: 74, pulse: 76, oxygen: 98 }
  },
  skinInfection: {
    diagnosis: 'Skin infection',
    plan: 'Keep the area clean and dry. Complete the antibiotics.',
    rx: [{ medicine: 'Flucloxacillin', dose: '500 mg', frequency: 'Four times a day', days: 7 }],
    labs: [],
    vitals: { temperature: 36.9, systolic: 120, diastolic: 78, pulse: 80, oxygen: 98 }
  },
  typhoid: {
    diagnosis: 'Typhoid fever',
    plan: 'Complete the antibiotics, drink boiled or bottled water and rest.',
    rx: [{ medicine: 'Ciprofloxacin', dose: '500 mg', frequency: 'Twice a day', days: 7 }],
    labs: [],
    vitals: { temperature: 38.6, systolic: 112, diastolic: 70, pulse: 92, oxygen: 98 }
  },
  chestInfection: {
    diagnosis: 'Chest infection',
    plan: 'Complete the antibiotics, rest and drink plenty of fluids.',
    rx: [{ medicine: 'Amoxicillin', dose: '500 mg', frequency: 'Three times a day', days: 7 }],
    labs: [],
    vitals: { temperature: 37.8, systolic: 118, diastolic: 76, pulse: 92, oxygen: 96 }
  }
};

async function main() {
  const adminEmail = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  if (!adminEmail || !adminPassword || adminPassword.length < 12) {
    throw new Error('Set SEED_ADMIN_EMAIL and a unique SEED_ADMIN_PASSWORD of at least 12 characters in .env');
  }

  await wipe();
  const demoHash = await argon2.hash(DEMO_PASSWORD, { type: argon2.argon2id });
  const adminHash = await argon2.hash(adminPassword, { type: argon2.argon2id });

  // ---------------------------------------------------------------- system admin
  await db.user.create({
    data: { email: adminEmail, name: 'System Admin', passwordHash: adminHash, isSystemAdmin: true, active: true, mustChangePassword: false, jobTitle: 'System admin' }
  });

  // ---------------------------------------------------------------- hospitals + roles
  const T = await db.hospital.create({
    data: { name: 'Testing Hospital', code: 'TEST-01', phone: '000 000 000', email: null, city: 'Mogadishu', address: 'Example address', plan: 'PREMIUM', subscriptionEnds: new Date('2027-12-31T00:00:00.000Z'), active: true }
  });
  const S = await db.hospital.create({
    data: { name: 'Second Testing Hospital', code: 'TEST-02', phone: '000 000 000', email: null, city: 'Hargeisa', address: 'Example address', plan: 'TRIAL', subscriptionEnds: new Date('2027-01-30T00:00:00.000Z'), active: true }
  });
  const hospitalByKey: Record<HospKey, typeof T> = { T, S };
  const sets = standardRolePermissions();
  const roleByKey: Record<HospKey, Record<string, { id: string; name: string }>> = { T: {}, S: {} };
  for (const key of ['T', 'S'] as HospKey[]) {
    for (const [name, permissions] of Object.entries(sets)) {
      const role = await db.role.create({
        data: {
          hospitalId: hospitalByKey[key].id,
          name,
          description: ROLE_DESCRIPTIONS[name],
          isStandard: true,
          isDoctor: name === 'Doctor',
          permissions: permissions.filter((p) => ALL_PERMISSION_KEYS.includes(p))
        }
      });
      roleByKey[key][name] = role;
    }
  }

  // ---------------------------------------------------------------- users
  type UserKey = 'ayaan' | 'abdirahman' | 'mahad' | 'sahra' | 'hodan' | 'ifrah' | 'khalid' | 'fadumo' | 'maryan' | 'abdikarim' | 'leyla';
  const userByKey = {} as Record<UserKey, { id: string; name: string; hospitalId: string | null; hospitalKey: HospKey | null; searchAccountId: string | null }>;

  async function addStaff(key: UserKey, hospitalKey: HospKey, name: string, email: string, roleName: string, extra: { specialisation?: string; licenseNumber?: string; jobTitle?: string; phone?: string } = {}) {
    const user = await db.user.create({
      data: {
        name, email, hospitalId: hospitalByKey[hospitalKey].id, roleId: roleByKey[hospitalKey][roleName].id,
        passwordHash: demoHash, active: true, mustChangePassword: false, ...extra
      }
    });
    userByKey[key] = { id: user.id, name: user.name, hospitalId: user.hospitalId, hospitalKey, searchAccountId: null };
    return user;
  }

  await addStaff('ayaan', 'T', 'Ayaan Jama', 'staff@testing-hospital.test', 'Staff', { jobTitle: 'Receptionist' });
  await addStaff('abdirahman', 'T', 'Dr. Abdirahman Yusuf', 'doctor@testing-hospital.test', 'Doctor', { specialisation: 'General medicine', licenseNumber: 'MED-0001' });
  await addStaff('mahad', 'T', 'Dr. Mahad Farah', 'doctor3@testing-hospital.test', 'Doctor', { specialisation: 'Internal medicine', licenseNumber: 'MED-0002' });
  await addStaff('sahra', 'T', 'Dr. Sahra Ismail', 'doctor2@testing-hospital.test', 'Doctor', { specialisation: 'Paediatrics', licenseNumber: 'MED-0003' });
  await addStaff('hodan', 'T', 'Hodan Warsame', 'admin@testing-hospital.test', 'Hospital admin');
  await addStaff('ifrah', 'T', 'Ifrah Abdi', 'lab@testing-hospital.test', 'Staff', { jobTitle: 'Lab technician' });
  await addStaff('khalid', 'T', 'Khalid Nur', 'nurse@testing-hospital.test', 'Nurse', { jobTitle: 'Ward nurse' });

  await addStaff('fadumo', 'S', 'Dr. Fadumo Hassan', 'doctor@second-testing.test', 'Doctor', { specialisation: 'General medicine', licenseNumber: 'MED-1001' });
  await addStaff('maryan', 'S', 'Maryan Ahmed', 'nurse@second-testing.test', 'Nurse', { jobTitle: 'Ward nurse' });
  await addStaff('abdikarim', 'S', 'Abdikarim Ali', 'admin@second-testing.test', 'Hospital admin');

  // ---------------------------------------------------------------- search account
  const embassy = await db.searchAccount.create({ data: { name: 'Testing Embassy', country: 'Example country', phone: '000 000 000', email: null, address: null, active: true } });
  const leyla = await db.user.create({ data: { name: 'Leyla Osman', email: 'user@testing-embassy.test', passwordHash: demoHash, searchAccountId: embassy.id, active: true, mustChangePassword: false } });
  userByKey.leyla = { id: leyla.id, name: leyla.name, hospitalId: null, hospitalKey: null, searchAccountId: embassy.id };

  // ---------------------------------------------------------------- patients
  type PatientKey =
    | 'amina' | 'ahmed' | 'bashir' | 'daud' | 'deqa' | 'fadumo' | 'guled' | 'halima' | 'hibo' | 'hodan'
    | 'ibrahim' | 'khadija' | 'mohamed' | 'nasra' | 'nuur' | 'safiya' | 'yusuf' | 'zamzam' | 'abdirahmanM' | 'ubah'
    | 'hassan' | 'fatima' | 'mohamedN' | 'abdirahmanA';

  type PatientSeed = { number: string; name: string; mother: string; dob: [number, number, number]; gender: Gender; phone: string; city: string; blood: string; reg: 'T' | 'S'; regAt: [number, number, number]; nationalId?: string; address?: string; emergencyName?: string; emergencyPhone?: string };

  const patientSeeds: Record<PatientKey, PatientSeed> = {
    amina: { number: 'DL-68026677', name: 'Amina Ali Hirsi', mother: 'Nasra Abdi', dob: [2009, 2, 27], gender: 'FEMALE', phone: '+252610000001', city: 'Mogadishu', blood: 'A+', reg: 'T', regAt: [2026, 3, 6], nationalId: 'TEST-ID-0001', address: 'Mogadishu', emergencyName: 'Hassan Ali', emergencyPhone: '0620000001' },
    ahmed: { number: 'DL-30098050', name: 'Ahmed Mohamed Roble', mother: 'Halima Osman', dob: [2019, 6, 19], gender: 'MALE', phone: '+252610000002', city: 'Mogadishu', blood: 'O+', reg: 'T', regAt: [2026, 1, 12] },
    bashir: { number: 'DL-10744285', name: 'Bashir Abdi Gedi', mother: 'Fadumo Ali', dob: [2009, 12, 8], gender: 'MALE', phone: '+252610000004', city: 'Mogadishu', blood: 'A+', reg: 'T', regAt: [2026, 1, 15] },
    daud: { number: 'DL-81255868', name: 'Daud Farah Awale', mother: 'Amina Hassan', dob: [1954, 2, 26], gender: 'MALE', phone: '+252610000006', city: 'Mogadishu', blood: 'B+', reg: 'T', regAt: [2026, 1, 19] },
    deqa: { number: 'DL-76119752', name: 'Deqa Nuur Diriye', mother: 'Sahra Mohamed', dob: [1978, 10, 2], gender: 'FEMALE', phone: '+252610000021', city: 'Mogadishu', blood: 'O+', reg: 'T', regAt: [2026, 1, 21] },
    fadumo: { number: 'DL-33544142', name: 'Fadumo Osman Elmi', mother: 'Maryan Abdi', dob: [2018, 12, 17], gender: 'FEMALE', phone: '+252610000003', city: 'Mogadishu', blood: 'A+', reg: 'T', regAt: [2026, 1, 26] },
    guled: { number: 'DL-59665703', name: 'Guled Salad Hirsi', mother: 'Fartun Ahmed', dob: [2006, 12, 22], gender: 'MALE', phone: '+252610000008', city: 'Mogadishu', blood: 'O+', reg: 'T', regAt: [2026, 2, 2] },
    halima: { number: 'DL-30645910', name: 'Halima Hussein Roble', mother: 'Zainab Ali', dob: [1997, 5, 9], gender: 'FEMALE', phone: '+252610000023', city: 'Mogadishu', blood: 'A+', reg: 'T', regAt: [2026, 2, 4] },
    hibo: { number: 'DL-48372915', name: 'Hibo Nuur Shire', mother: 'Asha Abdi', dob: [1994, 3, 15], gender: 'FEMALE', phone: '+252610000005', city: 'Mogadishu', blood: 'B+', reg: 'T', regAt: [2026, 2, 7] },
    hodan: { number: 'DL-91527364', name: 'Hodan Abdi Warsame', mother: 'Muna Hassan', dob: [1985, 8, 20], gender: 'FEMALE', phone: '+252610000007', city: 'Mogadishu', blood: 'O+', reg: 'T', regAt: [2026, 2, 9] },
    ibrahim: { number: 'DL-27461058', name: 'Ibrahim Abdi Shire', mother: 'Fatima Nur', dob: [1990, 1, 30], gender: 'MALE', phone: '+252610000012', city: 'Mogadishu', blood: 'A+', reg: 'T', regAt: [2026, 2, 11] },
    khadija: { number: 'DL-60381247', name: 'Khadija Hussein Diriye', mother: 'Hawa Ali', dob: [1970, 4, 12], gender: 'FEMALE', phone: '+252610000014', city: 'Mogadishu', blood: 'O+', reg: 'T', regAt: [2026, 2, 14] },
    mohamed: { number: 'DL-74829105', name: 'Mohamed Ali Nur', mother: 'Safia Hassan', dob: [1982, 11, 5], gender: 'MALE', phone: '+252610000015', city: 'Mogadishu', blood: 'A+', reg: 'T', regAt: [2026, 2, 16] },
    nasra: { number: 'DL-51938462', name: 'Nasra Osman Gedi', mother: 'Amina Farah', dob: [1988, 6, 25], gender: 'FEMALE', phone: '+252610000011', city: 'Mogadishu', blood: 'B+', reg: 'T', regAt: [2026, 2, 18] },
    nuur: { number: 'DL-83617529', name: 'Nuur Ahmed Farah', mother: 'Halima Mohamed', dob: [1975, 9, 14], gender: 'MALE', phone: '+252610000016', city: 'Mogadishu', blood: 'O+', reg: 'T', regAt: [2026, 2, 20] },
    safiya: { number: 'DL-46290813', name: 'Safiya Nuur Awale', mother: 'Deqa Hassan', dob: [1999, 2, 11], gender: 'FEMALE', phone: '+252610000013', city: 'Mogadishu', blood: 'A+', reg: 'T', regAt: [2026, 2, 23] },
    yusuf: { number: 'DL-92574618', name: 'Yusuf Hassan Ali', mother: 'Fadumo Osman', dob: [1992, 7, 7], gender: 'MALE', phone: '+252610000017', city: 'Mogadishu', blood: 'B+', reg: 'T', regAt: [2026, 2, 25] },
    zamzam: { number: 'DL-35186207', name: 'Zamzam Abdi Osman', mother: 'Khadija Nur', dob: [2001, 10, 19], gender: 'FEMALE', phone: '+252610000018', city: 'Mogadishu', blood: 'O+', reg: 'T', regAt: [2026, 2, 27] },
    abdirahmanM: { number: 'DL-68401935', name: 'Abdirahman Mohamed Farah', mother: 'Sahra Ali', dob: [1968, 5, 3], gender: 'MALE', phone: '+252610000019', city: 'Mogadishu', blood: 'A+', reg: 'T', regAt: [2026, 3, 1] },
    ubah: { number: 'DL-70294516', name: 'Ubah Hassan Mohamed', mother: 'Nasra Warsame', dob: [1996, 12, 1], gender: 'FEMALE', phone: '+252610000020', city: 'Mogadishu', blood: 'B+', reg: 'T', regAt: [2026, 3, 3] },
    hassan: { number: 'DL-21948376', name: 'Hassan Mohamed Elmi', mother: 'Amina Diriye', dob: [1977, 4, 12], gender: 'MALE', phone: '+252610000010', city: 'Hargeisa', blood: 'O+', reg: 'S', regAt: [2026, 1, 10] },
    fatima: { number: 'DL-84512096', name: 'Fatima Ahmed Ali', mother: 'Halima Nur', dob: [1988, 9, 3], gender: 'FEMALE', phone: '+252610000022', city: 'Hargeisa', blood: 'A+', reg: 'S', regAt: [2026, 1, 24] },
    mohamedN: { number: 'DL-37658402', name: 'Mohamed Nur Hassan', mother: 'Deqa Ali', dob: [1995, 1, 21], gender: 'MALE', phone: '+252610000024', city: 'Hargeisa', blood: 'O+', reg: 'S', regAt: [2026, 2, 6] },
    abdirahmanA: { number: 'DL-93047261', name: 'Abdirahman Ali Farah', mother: 'Fadumo Hassan', dob: [1966, 7, 14], gender: 'MALE', phone: '+252610000025', city: 'Hargeisa', blood: 'B+', reg: 'S', regAt: [2026, 2, 15] }
  };

  const patientByKey = {} as Record<PatientKey, { id: string; patientNumber: string; fullName: string }>;
  for (const [key, s] of Object.entries(patientSeeds) as [PatientKey, PatientSeed][]) {
    const registrant = s.reg === 'T' ? userByKey.ayaan : userByKey.abdikarim;
    const patient = await db.patient.create({
      data: {
        patientNumber: s.number, fullName: s.name, motherName: s.mother, dateOfBirth: dob(...s.dob), gender: s.gender,
        bloodGroup: s.blood, nationalId: s.nationalId ?? null, phone: s.phone, city: s.city, address: s.address ?? null,
        emergencyContactName: s.emergencyName ?? null, emergencyContactPhone: s.emergencyPhone ?? null,
        registeredByHospitalId: s.reg === 'T' ? T.id : S.id, registeredById: registrant.id,
        createdAt: at(s.regAt[0], s.regAt[1], s.regAt[2], 9, 0)
      }
    });
    patientByKey[key] = { id: patient.id, patientNumber: patient.patientNumber, fullName: patient.fullName };
  }

  // ---------------------------------------------------------------- visits
  const visitIds: Record<string, string> = {};
  let rxCounter = 0;

  async function completed(patientKey: PatientKey, hospitalKey: HospKey, doctorKey: UserKey, createdAt: Date, reason: string, dxKey: DxKey, extra: {
    type?: VisitType; notes?: string; vitals?: Vitals; rx?: RxInput[]; labs?: LabInput[]; followUp?: Date; durationMin?: number; createdBy?: UserKey; plan?: string;
    treatments?: (TreatmentInput & { void?: { reason: string; by: UserKey } })[];
  } = {}) {
    const dx = DX[dxKey];
    const patient = patientByKey[patientKey];
    const doctor = userByKey[doctorKey];
    const hospitalId = hospitalByKey[hospitalKey].id;
    const type = extra.type ?? 'OUTPATIENT';
    const rx = extra.rx ?? dx.rx;
    const labs = extra.labs ?? dx.labs;
    const vitals = { ...STD_VITALS, ...dx.vitals, ...(extra.vitals ?? {}) };
    const completedAt = addMinutes(createdAt, extra.durationMin ?? 25);
    const visit = await db.visit.create({
      data: {
        patientId: patient.id, hospitalId, type, status: 'COMPLETED', doctorId: doctor.id,
        createdById: userByKey[extra.createdBy ?? doctorKey].id, createdAt,
        reason, examinationNotes: extra.notes ?? 'Alert and stable. Examination findings match the diagnosis.',
        diagnosis: dx.diagnosis, treatmentPlan: extra.plan ?? dx.plan, followUpDate: extra.followUp ?? null,
        completedAt, completedById: doctor.id,
        ...vitals
      }
    });
    visitIds[`${patientKey}:${createdAt.getTime()}`] = visit.id;
    for (const r of rx) {
      await db.prescription.create({
        data: {
          visitId: visit.id, hospitalId, medicine: r.medicine, dose: r.dose, frequency: r.frequency,
          days: r.days ?? null, instructions: r.instructions ?? null, prescribedById: doctor.id,
          createdAt: addMinutes(createdAt, 2 + (rxCounter % 3)), updatedAt: addMinutes(createdAt, 2)
        }
      });
      rxCounter++;
    }
    let offset = 10;
    for (const lab of labs) {
      await db.labTest.create({
        data: {
          visitId: visit.id, hospitalId, name: lab.name, status: 'COMPLETED', result: lab.result, unit: lab.unit ?? null,
          normalRange: lab.normalRange ?? null, abnormal: lab.abnormal ?? false, orderedById: doctor.id,
          orderedAt: addMinutes(createdAt, offset), resultedById: doctor.id, resultedAt: addMinutes(createdAt, offset + 12)
        }
      });
      offset += 2;
    }
    for (const t of extra.treatments ?? []) {
      const givenById = userByKey[t.givenBy ?? doctorKey].id;
      const givenAt = addMinutes(createdAt, t.minutesAfter ?? 15);
      await db.treatmentGiven.create({
        data: {
          visitId: visit.id, hospitalId, type: t.type, name: t.name, dose: t.dose ?? null, notes: t.notes ?? null,
          givenAt, givenById, createdAt: givenAt,
          voidedAt: t.void ? addMinutes(createdAt, (t.minutesAfter ?? 15) + 20) : null,
          voidedById: t.void ? userByKey[t.void.by].id : null,
          voidReason: t.void?.reason ?? null
        }
      });
    }
    return visit;
  }

  async function openVisit(patientKey: PatientKey, hospitalKey: HospKey, doctorKey: UserKey | null, createdBy: UserKey, createdAt: Date, reason: string, vitals: Vitals, labs: { name: string; orderedBy: UserKey; minutesAfter: number }[] = []) {
    const patient = patientByKey[patientKey];
    const hospitalId = hospitalByKey[hospitalKey].id;
    const visit = await db.visit.create({
      data: {
        patientId: patient.id, hospitalId, type: 'OUTPATIENT', status: 'OPEN', doctorId: doctorKey ? userByKey[doctorKey].id : null,
        createdById: userByKey[createdBy].id, createdAt, reason, ...vitals
      }
    });
    visitIds[`${patientKey}:${createdAt.getTime()}`] = visit.id;
    for (const lab of labs) {
      await db.labTest.create({
        data: { visitId: visit.id, hospitalId, name: lab.name, status: LabStatus.ORDERED, orderedById: userByKey[lab.orderedBy].id, orderedAt: addMinutes(createdAt, lab.minutesAfter) }
      });
    }
    return visit;
  }

  // ---- Testing Hospital: older visits (23)
  const aminaAug = await completed('amina', 'T', 'abdirahman', at(2026, 8, 25, 13, 31), 'Increased thirst and tiredness', 'diabetes', { createdBy: 'abdirahman' });
  const aminaNov = await completed('amina', 'T', 'abdirahman', at(2026, 11, 2, 12, 41), 'Fever, chills and headache for three days', 'malaria', { createdBy: 'abdirahman', followUp: dob(2026, 11, 9) });
  await completed('daud', 'T', 'sahra', at(2026, 11, 12, 10, 15), 'Knee pain when walking', 'osteoarthritisKnee');
  await completed('abdirahmanM', 'T', 'abdirahman', at(2026, 7, 8, 9, 10), 'Fever and chills', 'malaria');
  await completed('ubah', 'T', 'sahra', at(2026, 7, 12, 11, 20), 'Sore throat and cough', 'urti');
  await completed('ahmed', 'T', 'sahra', at(2026, 7, 18, 14, 5), 'Diarrhoea and vomiting for one day', 'gastroenteritis');
  await completed('fadumo', 'T', 'sahra', at(2026, 7, 22, 10, 40), 'Runny nose and mild fever', 'urti');
  await completed('hibo', 'T', 'abdirahman', at(2026, 7, 29, 16, 15), 'Burning when passing urine', 'uti');
  await completed('khadija', 'T', 'mahad', at(2026, 8, 3, 12, 0), 'Increased thirst and tiredness', 'diabetes', { labs: [{ name: 'HbA1c', result: '8.9', unit: '%', normalRange: 'Below 5.7%', abnormal: true }] });
  await completed('halima', 'T', 'abdirahman', at(2026, 8, 9, 9, 30), 'Headache and dizziness', 'hypertension');
  await completed('mohamed', 'T', 'mahad', at(2026, 8, 14, 13, 10), 'Burning pain in the upper stomach', 'pepticUlcer');
  await completed('nuur', 'T', 'abdirahman', at(2026, 8, 19, 15, 45), 'Lower back pain after lifting', 'lowBackPain');
  await completed('safiya', 'T', 'sahra', at(2026, 8, 24, 10, 20), 'Tiredness and shortness of breath', 'anaemia');
  await completed('yusuf', 'T', 'mahad', at(2026, 8, 28, 11, 50), 'Wheezing and shortness of breath at night', 'asthma');
  await completed('zamzam', 'T', 'sahra', at(2026, 9, 2, 9, 5), 'One-sided headache with nausea', 'migraine');
  await completed('ibrahim', 'T', 'abdirahman', at(2026, 9, 8, 16, 30), 'Itchy rash on the forearm', 'skinInfection');
  await completed('hassan', 'T', 'abdirahman', at(2026, 9, 15, 10, 0), 'Headache and dizziness', 'hypertension');
  await completed('fatima', 'T', 'sahra', at(2026, 9, 22, 12, 15), 'Burning when passing urine', 'uti');
  await completed('mohamedN', 'T', 'mahad', at(2026, 9, 30, 14, 25), 'Fever and stomach pain', 'typhoid');
  await completed('abdirahmanA', 'T', 'abdirahman', at(2026, 10, 7, 9, 40), 'Joint pain and stiffness', 'osteoarthritis');
  await completed('deqa', 'T', 'sahra', at(2026, 10, 14, 11, 10), 'Tiredness and pale eyes', 'anaemia');
  await completed('nasra', 'T', 'abdirahman', at(2026, 10, 21, 15, 0), 'Wheezing after dust', 'asthma');
  await completed('ubah', 'T', 'mahad', at(2026, 10, 29, 10, 30), 'Burning stomach pain', 'gastritis');

  // ---- Testing Hospital: completed visits this month (13)
  await completed('halima', 'T', 'sahra', at(2026, 12, 1, 9, 20), 'Headache and dizziness', 'hypertension', { rx: [], plan: 'Continue amlodipine and reduce salt.' });
  await completed('guled', 'T', 'mahad', at(2026, 12, 3, 10, 50), 'Fever and stomach pain', 'typhoid', {
    treatments: [
      { type: 'MEDICINE', name: 'Paracetamol', dose: '1 g', notes: 'Given for fever', givenBy: 'khalid', minutesAfter: 6 },
      { type: 'INJECTION', name: 'Ceftriaxone', dose: '1 g', notes: 'Given slowly into the vein', givenBy: 'khalid', minutesAfter: 14, void: { reason: 'Dose was recorded twice by mistake', by: 'khalid' } }
    ]
  });
  await completed('ibrahim', 'T', 'abdirahman', at(2026, 12, 4, 13, 35), 'Cough with yellow phlegm', 'chestInfection');
  await completed('deqa', 'T', 'sahra', at(2026, 12, 5, 11, 5), 'Tiredness and headache', 'anaemia', { rx: [], plan: 'Continue ferrous sulphate and repeat haemoglobin in one month.' });
  await completed('nasra', 'T', 'abdirahman', at(2026, 12, 6, 9, 45), 'Cough and wheezing', 'asthma', { rx: [], plan: 'Continue the inhaler and avoid dust.' });
  await completed('mohamed', 'T', 'mahad', at(2026, 12, 7, 15, 20), 'Burning stomach pain after food', 'gastritis');
  await completed('nuur', 'T', 'abdirahman', at(2026, 12, 8, 10, 10), 'Lower back pain', 'lowBackPain', { rx: [{ medicine: 'Paracetamol', dose: '500 mg', frequency: 'When needed', days: 5 }] });
  await completed('halima', 'T', 'abdirahman', at(2026, 12, 9, 12, 30), 'Headache and dizziness', 'hypertension', { rx: [], plan: 'Continue amlodipine. Blood pressure is improving.' });
  await completed('hassan', 'T', 'abdirahman', at(2026, 12, 10, 11, 45), 'Headache and dizziness', 'hypertension', { rx: [], plan: 'Continue amlodipine and reduce salt.' });
  await completed('safiya', 'T', 'sahra', at(2026, 12, 11, 14, 0), 'Tiredness and dizziness', 'anaemia', { rx: [], plan: 'Continue ferrous sulphate.' });
  await completed('yusuf', 'T', 'mahad', at(2026, 12, 12, 9, 30), 'Wheezing at night', 'asthma');
  await completed('zamzam', 'T', 'abdirahman', at(2026, 12, 14, 13, 15), 'Headache with nausea', 'migraine');
  await completed('guled', 'T', 'mahad', at(2026, 12, 15, 10, 25), 'Fever improving, still weak', 'typhoid', { rx: [], plan: 'Complete the antibiotics and drink plenty of fluids.' });

  // ---- Testing Hospital: open visits today (5)
  await openVisit('hibo', 'T', null, 'ayaan', at(2026, 12, 31, 16, 0), 'Burning when passing urine', { temperature: 37.1, systolic: 118, diastolic: 76, pulse: 78, oxygen: 99 });
  await openVisit('bashir', 'T', 'abdirahman', 'ayaan', at(2026, 12, 31, 16, 7), 'Increased thirst and tiredness', { temperature: 36.8, systolic: 110, diastolic: 70, pulse: 72, oxygen: 99 });
  await openVisit('fadumo', 'T', 'sahra', 'ayaan', at(2026, 12, 31, 16, 16), 'Fever and cough for two days', { temperature: 38.2, systolic: 100, diastolic: 64, pulse: 104, oxygen: 98 });
  const aminaDec = await openVisit('amina', 'T', 'abdirahman', 'ayaan', at(2026, 12, 31, 16, 28), 'Fever, chills and headache for three days', { temperature: 37.3, systolic: 113, diastolic: 88, pulse: 65, oxygen: 99 }, [{ name: 'Full blood count', orderedBy: 'abdirahman', minutesAfter: 7 }]);
  await openVisit('mohamed', 'T', 'mahad', 'ayaan', at(2026, 12, 31, 16, 35), 'Chest pain when breathing deeply', { temperature: 37.0, systolic: 124, diastolic: 80, pulse: 88, oxygen: 97 });

  void aminaDec;

  // ---- Second Testing Hospital (11)
  await completed('hassan', 'S', 'fadumo', at(2026, 2, 12, 9, 30), 'Headache and dizziness', 'hypertension');
  await completed('fatima', 'S', 'fadumo', at(2026, 3, 18, 10, 15), 'Fever and chills', 'malaria');
  await completed('mohamedN', 'S', 'fadumo', at(2026, 3, 24, 11, 0), 'Fever and stomach pain', 'typhoid');
  await completed('abdirahmanA', 'S', 'fadumo', at(2026, 4, 7, 9, 20), 'Knee pain when walking', 'osteoarthritis');
  await completed('hassan', 'S', 'fadumo', at(2026, 4, 21, 10, 40), 'Headache and dizziness', 'hypertension', { rx: [], plan: 'Continue amlodipine and reduce salt.' });
  await completed('amina', 'S', 'fadumo', at(2026, 6, 6, 10, 20), 'Headache and dizziness', 'hypertension', {
    rx: [{ medicine: 'Amlodipine', dose: '5 mg', frequency: 'Once a day', days: null, instructions: 'Take in the morning' }],
    plan: 'Reduce salt, walk daily and take amlodipine every morning.'
  });
  await completed('fatima', 'S', 'fadumo', at(2026, 7, 15, 9, 50), 'Tiredness and pale eyes', 'anaemia');
  await completed('mohamedN', 'S', 'fadumo', at(2026, 8, 28, 14, 10), 'Burning stomach pain', 'gastritis');
  await completed('abdirahmanA', 'S', 'fadumo', at(2026, 9, 16, 10, 5), 'Increased thirst and tiredness', 'diabetes', {
    rx: [{ medicine: 'Metformin', dose: '500 mg', frequency: 'Twice a day', days: null, instructions: 'Take with food' }],
    labs: [{ name: 'HbA1c', result: '7.8', unit: '%', normalRange: 'Below 5.7%', abnormal: true }]
  });
  await completed('hassan', 'S', 'fadumo', at(2026, 10, 20, 11, 30), 'Fever and chills', 'malaria');
  await completed('fatima', 'S', 'fadumo', at(2026, 12, 3, 10, 10), 'Cough with yellow phlegm', 'chestInfection');

  const pdfText = '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n4 0 obj<</Length 59>>stream\nBT /F1 14 Tf 30 120 Td (HbA1c lab report - demo) Tj ET\nendstream endobj\n5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n';
  const pdfBuffer = Buffer.from(pdfText, 'latin1');
  await db.document.create({
    data: {
      visitId: aminaAug.id, hospitalId: T.id, name: 'HbA1c lab report', fileName: 'hba1c-lab-report.pdf', mimeType: 'application/pdf',
      size: pdfBuffer.length, data: pdfBuffer.toString('base64'), uploadedById: userByKey.abdirahman.id, uploadedAt: at(2026, 8, 25, 14, 5)
    }
  });

  // ---------------------------------------------------------------- allergies & conditions
  await db.allergyCondition.create({
    data: { patientId: patientByKey.amina.id, type: 'ALLERGY', text: 'Penicillin: rash and swelling', active: true, hospitalId: T.id, recordedById: userByKey.ayaan.id, createdAt: at(2026, 12, 31, 16, 30) }
  });
  await db.allergyCondition.create({
    data: { patientId: patientByKey.daud.id, type: 'CONDITION', text: 'Hypertension', active: true, hospitalId: T.id, recordedById: userByKey.abdirahman.id, createdAt: at(2026, 11, 12, 10, 30) }
  });
  await db.allergyCondition.create({
    data: { patientId: patientByKey.khadija.id, type: 'CONDITION', text: 'Type 2 diabetes', active: true, hospitalId: T.id, recordedById: userByKey.mahad.id, createdAt: at(2026, 8, 3, 12, 20) }
  });
  await db.allergyCondition.create({
    data: { patientId: patientByKey.yusuf.id, type: 'CONDITION', text: 'Bronchial asthma', active: true, hospitalId: T.id, recordedById: userByKey.mahad.id, createdAt: at(2026, 8, 28, 12, 5) }
  });
  await db.allergyCondition.create({
    data: { patientId: patientByKey.hassan.id, type: 'CONDITION', text: 'Hypertension', active: true, hospitalId: S.id, recordedById: userByKey.fadumo.id, createdAt: at(2026, 2, 12, 9, 50) }
  });
  await db.allergyCondition.create({
    data: { patientId: patientByKey.deqa.id, type: 'ALLERGY', text: 'Aspirin: stomach upset', active: true, hospitalId: T.id, recordedById: userByKey.sahra.id, createdAt: at(2026, 10, 14, 11, 25) }
  });
  // One allergy that no longer applies, kept for history rather than deleted.
  await db.allergyCondition.create({
    data: {
      patientId: patientByKey.halima.id, type: 'ALLERGY', text: 'Seafood: itching', active: false, hospitalId: T.id,
      recordedById: userByKey.abdirahman.id, createdAt: at(2026, 8, 9, 9, 45), endedAt: at(2026, 12, 1, 9, 40), endedById: userByKey.sahra.id
    }
  });

  // ---------------------------------------------------------------- appointments
  const apptSeeds: { patient: PatientKey; doctor: UserKey; when: Date; reason: string; created: Date; status?: AppointmentStatus }[] = [
    { patient: 'khadija', doctor: 'abdirahman', when: at(2026, 12, 31, 15, 0), reason: 'Follow-up review', created: at(2026, 12, 29, 10, 0) },
    { patient: 'hassan', doctor: 'abdirahman', when: at(2027, 1, 1, 10, 0), reason: 'Follow-up review', created: at(2026, 12, 29, 10, 5) },
    { patient: 'nasra', doctor: 'sahra', when: at(2027, 1, 1, 11, 0), reason: 'Follow-up review', created: at(2026, 12, 29, 10, 8) },
    { patient: 'ibrahim', doctor: 'mahad', when: at(2027, 1, 1, 12, 0), reason: 'Follow-up review', created: at(2026, 12, 29, 10, 11) },
    { patient: 'safiya', doctor: 'abdirahman', when: at(2027, 1, 1, 13, 0), reason: 'Follow-up review', created: at(2026, 12, 29, 10, 14) },
    { patient: 'deqa', doctor: 'sahra', when: at(2027, 1, 2, 9, 0), reason: 'Review blood test results', created: at(2026, 12, 30, 9, 15) },
    { patient: 'yusuf', doctor: 'mahad', when: at(2027, 1, 2, 10, 30), reason: 'Asthma review', created: at(2026, 12, 30, 9, 20) }
  ];
  for (const a of apptSeeds) {
    await db.appointment.create({
      data: {
        patientId: patientByKey[a.patient].id, hospitalId: T.id, doctorId: userByKey[a.doctor].id, scheduledAt: a.when,
        reason: a.reason, status: a.status ?? 'SCHEDULED', createdById: userByKey.ayaan.id, createdAt: a.created
      }
    });
  }

  // ---------------------------------------------------------------- activity log
  type AuditSeed = { when: Date; actor: UserKey; activity: string; fields?: string; entityType?: string; entityId?: string };
  const auditSeeds: AuditSeed[] = [
    { when: at(2026, 3, 6, 9, 12), actor: 'ayaan', activity: 'Registered patient Amina Ali Hirsi (DL-68026677)', entityType: 'patient', entityId: patientByKey.amina.id },
    { when: at(2026, 8, 25, 13, 31), actor: 'abdirahman', activity: 'Started a new visit for patient DL-68026677', entityType: 'visit', entityId: aminaAug.id },
    { when: at(2026, 8, 25, 13, 33), actor: 'abdirahman', activity: 'Prescribed Metformin for patient DL-68026677', entityType: 'visit', entityId: aminaAug.id },
    { when: at(2026, 8, 25, 13, 41), actor: 'abdirahman', activity: 'Ordered lab test "HbA1c" for patient DL-68026677', entityType: 'visit', entityId: aminaAug.id },
    { when: at(2026, 8, 25, 13, 53), actor: 'abdirahman', activity: 'Entered result for lab test "HbA1c" for patient DL-68026677', fields: 'Result', entityType: 'visit', entityId: aminaAug.id },
    { when: at(2026, 8, 25, 13, 56), actor: 'abdirahman', activity: 'Completed visit #1 of patient DL-68026677', fields: 'Status', entityType: 'visit', entityId: aminaAug.id },
    { when: at(2026, 8, 25, 14, 5), actor: 'abdirahman', activity: 'Uploaded document "HbA1c lab report" to patient DL-68026677', entityType: 'visit', entityId: aminaAug.id },
    { when: at(2026, 11, 2, 12, 41), actor: 'abdirahman', activity: 'Started a new visit for patient DL-68026677', entityType: 'visit', entityId: aminaNov.id },
    { when: at(2026, 11, 2, 12, 43), actor: 'abdirahman', activity: 'Prescribed Artemether/lumefantrine for patient DL-68026677', entityType: 'visit', entityId: aminaNov.id },
    { when: at(2026, 11, 2, 12, 51), actor: 'abdirahman', activity: 'Ordered lab test "Malaria rapid test" for patient DL-68026677', entityType: 'visit', entityId: aminaNov.id },
    { when: at(2026, 11, 2, 12, 55), actor: 'abdirahman', activity: 'Entered result for lab test "Malaria rapid test" for patient DL-68026677', fields: 'Result', entityType: 'visit', entityId: aminaNov.id },
    { when: at(2026, 11, 2, 13, 6), actor: 'abdirahman', activity: 'Completed visit #2 of patient DL-68026677', fields: 'Status', entityType: 'visit', entityId: aminaNov.id },
    { when: at(2026, 12, 29, 10, 0), actor: 'ayaan', activity: 'Booked an appointment for patient DL-60381247', entityType: 'appointment' },
    { when: at(2026, 12, 31, 16, 0), actor: 'ayaan', activity: 'Started a new visit for patient DL-48372915' },
    { when: at(2026, 12, 31, 16, 28), actor: 'ayaan', activity: 'Started a new visit for patient DL-68026677', entityType: 'visit', entityId: aminaDec.id },
    { when: at(2026, 12, 31, 16, 30), actor: 'ayaan', activity: 'Added allergy "Penicillin: rash and swelling" to patient DL-68026677', entityType: 'patient', entityId: patientByKey.amina.id },
    { when: at(2026, 12, 31, 16, 35), actor: 'abdirahman', activity: 'Ordered lab test "Full blood count" for patient DL-68026677', entityType: 'visit', entityId: aminaDec.id },
    { when: at(2026, 12, 31, 16, 38), actor: 'abdirahman', activity: 'Opened visit #3 of patient DL-68026677', entityType: 'visit', entityId: aminaDec.id },
    { when: at(2026, 12, 31, 16, 38), actor: 'abdirahman', activity: 'Opened the printable record of patient DL-68026677', entityType: 'patient', entityId: patientByKey.amina.id },
    { when: at(2026, 12, 31, 16, 40), actor: 'leyla', activity: 'Opened the record of patient DL-68026677', entityType: 'patient', entityId: patientByKey.amina.id }
  ];
  for (const a of auditSeeds) {
    const actor = userByKey[a.actor];
    await db.auditLog.create({
      data: {
        at: a.when, actorId: actor.id, actorName: actor.name,
        actorType: actor.hospitalId ? 'HOSPITAL_STAFF' : actor.searchAccountId ? 'SEARCH_ACCOUNT' : 'SYSTEM_ADMIN',
        hospitalId: actor.hospitalId, searchAccountId: actor.searchAccountId,
        activity: a.activity, fieldsChanged: a.fields ?? null, ipAddress: '127.0.0.1', entityType: a.entityType ?? null, entityId: a.entityId ?? null
      }
    });
  }

  // ---------------------------------------------------------------- summary
  const [hospitals, users, patients, visits, visitRx, alerts, appts, logs] = await Promise.all([
    db.hospital.count(), db.user.count({ where: { OR: [{ hospitalId: { not: null } }] } }), db.patient.count(), db.visit.count(), db.prescription.count(), db.allergyCondition.count(), db.appointment.count(), db.auditLog.count()
  ]);
  console.log(`Seeded: ${hospitals} hospitals, ${users} staff/search users, ${patients} patients, ${visits} visits, ${visitRx} prescriptions, ${alerts} alerts, ${appts} appointments, ${logs} audit entries.`);
  console.log(`System admin: ${adminEmail}`);
  console.log(`Demo password for all seeded hospital and search-embassy accounts: ${DEMO_PASSWORD}`);
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => db.$disconnect());
