/* eslint-disable no-console */
import { Gender, Plan, PrismaClient } from '@prisma/client';

const db = new PrismaClient();
const TOTAL_HOSPITALS = 34;
const PATIENTS_PER_HOSPITAL = 1300;
const BATCH_SIZE = 500;

const cities = [
  'Hargeisa', 'Berbera', 'Burao', 'Borama', 'Gabiley', 'Erigavo', 'Las Anod', 'Sheikh',
  'Zeila', 'Ainabo', 'Oodweyne', 'Taleh', 'Wajaale', 'Lughaya', 'Maydh', 'Ceel Afweyn'
];
const firstNames = [
  'Amina', 'Hassan', 'Sahra', 'Abdirahman', 'Hibo', 'Mahad', 'Fadumo', 'Yusuf', 'Deqa', 'Khalid',
  'Nasra', 'Ahmed', 'Leyla', 'Omar', 'Zamzam', 'Ismail', 'Halima', 'Guled', 'Ayaan', 'Mohamed'
];
const familyNames = [
  'Ali', 'Hassan', 'Osman', 'Abdi', 'Mohamud', 'Warsame', 'Yusuf', 'Ismail', 'Farah', 'Jama',
  'Aden', 'Ibrahim', 'Muse', 'Nur', 'Hashi', 'Ahmed', 'Said', 'Dualeh'
];
const bloodGroups = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;

function patientName(index: number, hospitalIndex: number): string {
  return `${firstNames[(index + hospitalIndex * 3) % firstNames.length]} ${familyNames[(index * 7 + hospitalIndex) % familyNames.length]}`;
}

async function main() {
  let hospitals = await db.hospital.findMany({ orderBy: { createdAt: 'asc' } });

  for (let index = hospitals.length + 1; index <= TOTAL_HOSPITALS; index += 1) {
    const code = `DL-DEMO-${String(index).padStart(2, '0')}`;
    const createdAt = new Date(Date.now() - (TOTAL_HOSPITALS - index) * 86400000);
    const plan: Plan = index % 3 === 0 ? 'PREMIUM' : index % 3 === 1 ? 'BASIC' : 'TRIAL';
    const active = index % 11 !== 0;
    const subscriptionEnds = index % 9 === 0
      ? new Date('2027-01-28T00:00:00.000Z')
      : new Date('2028-12-31T00:00:00.000Z');
    await db.hospital.create({
      data: {
        name: `DaryeelLink Demo Hospital ${String(index).padStart(2, '0')}`,
        code,
        phone: `+252 63 ${String(410000 + index).slice(-6)}`,
        email: `hospital${String(index).padStart(2, '0')}@demo.daryeellink.test`,
        city: cities[(index - 1) % cities.length],
        address: `Demo District ${String(index).padStart(2, '0')}`,
        plan,
        subscriptionEnds,
        active,
        createdAt,
        updatedAt: createdAt
      }
    });
  }

  hospitals = await db.hospital.findMany({ orderBy: { code: 'asc' } });
  let addedPatients = 0;

  for (let hospitalIndex = 0; hospitalIndex < hospitals.length; hospitalIndex += 1) {
    const hospital = hospitals[hospitalIndex];
    const existingCount = await db.patient.count({ where: { registeredByHospitalId: hospital.id } });
    const missingCount = Math.max(0, PATIENTS_PER_HOSPITAL - existingCount);
    if (missingCount === 0) continue;

    for (let offset = 0; offset < missingCount; offset += BATCH_SIZE) {
      const batchCount = Math.min(BATCH_SIZE, missingCount - offset);
      const batch = Array.from({ length: batchCount }, (_, batchOffset) => {
        const localIndex = existingCount + offset + batchOffset;
        const sequence = hospitalIndex * PATIENTS_PER_HOSPITAL + localIndex + 1;
        const year = 1938 + ((localIndex * 13 + hospitalIndex * 7) % 87);
        const month = (localIndex % 12) + 1;
        const day = (localIndex % 27) + 1;
        const gender: Gender = (localIndex + hospitalIndex) % 2 === 0 ? 'FEMALE' : 'MALE';

        return {
          patientNumber: `DL-${String(80000000 + sequence).padStart(8, '0')}`,
          fullName: patientName(localIndex, hospitalIndex),
          motherName: `${firstNames[(localIndex * 3 + 5) % firstNames.length]} ${familyNames[(localIndex * 5 + 2) % familyNames.length]}`,
          dateOfBirth: new Date(Date.UTC(year, month - 1, day)),
          gender,
          bloodGroup: localIndex % 5 === 0 ? null : bloodGroups[(localIndex + hospitalIndex) % bloodGroups.length],
          phone: localIndex % 4 === 0 ? null : `+252 63 ${String(520000 + (sequence % 470000)).slice(-6)}`,
          city: hospital.city,
          address: `Demo Ward ${String((localIndex % 18) + 1).padStart(2, '0')}`,
          registeredByHospitalId: hospital.id,
          registeredById: 'seed-scale-demo'
        };
      });
      await db.patient.createMany({ data: batch });
      addedPatients += batchCount;
    }
  }

  const [hospitalCount, patientCount] = await Promise.all([db.hospital.count(), db.patient.count()]);
  console.log(`Scale demo ready: ${hospitalCount} hospitals and ${patientCount} patients total.`);
  console.log(`Added ${addedPatients} synthetic patients; each hospital now has up to ${PATIENTS_PER_HOSPITAL}.`);
  console.log('Existing users, visits, audit entries, and other records were left in place.');
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => db.$disconnect());
