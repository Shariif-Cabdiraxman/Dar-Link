import { ChangeEvent, FormEvent, useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  api, apiBlob, ApiError, DoctorOption, DocumentRow, LabRow, mutate, PatientRecord, RxRow,
  StaffOption, TreatmentRow, VisitDetail, VisitRow
} from '../api';
import { usePrincipal } from '../auth';
import {
  fmtDate, fmtDateTime, fmtTime, formatBytes, prescriptionLine, toLocalInput
} from '../format';
import { Icon } from '../icons';
import { Badge, Card, ErrorAlert, Field, Loading, PageHead, PatientBanner } from '../ui';

const VISIT_TYPES: [string, string][] = [['OUTPATIENT', 'Outpatient'], ['EMERGENCY', 'Emergency'], ['INPATIENT', 'Inpatient'], ['FOLLOW_UP', 'Follow-up']];
const TREATMENT_TYPES: [string, string][] = [['MEDICINE', 'Medicine'], ['INJECTION', 'Injection'], ['BANDAGE', 'Bandage'], ['VACCINE', 'Vaccine'], ['SURGERY', 'Surgery']];

type VitalsForm = { temperature: string; systolic: string; diastolic: string; pulse: string; oxygen: string; weight: string; height: string };

function VitalsInputs({ vitals, setVitals }: { vitals: VitalsForm; setVitals: (next: VitalsForm) => void }) {
  const keys: [keyof VitalsForm, string][] = [
    ['temperature', 'Temperature (°C)'], ['systolic', 'Systolic (mmHg)'], ['diastolic', 'Diastolic (mmHg)'], ['pulse', 'Pulse (bpm)'],
    ['oxygen', 'Oxygen (%)'], ['weight', 'Weight (kg)'], ['height', 'Height (cm)']
  ];
  return (
    <div className="form-grid form-grid--4">
      {keys.map(([key, label]) => (
        <Field key={key} label={label}>
          <input className="input" type="number" step="any" inputMode="decimal" value={vitals[key]} onChange={(e) => setVitals({ ...vitals, [key]: e.target.value })} />
        </Field>
      ))}
    </div>
  );
}

function vitalsPayload(v: VitalsForm): Record<string, number | null> {
  const out: Record<string, number | null> = {};
  for (const key of Object.keys(v) as (keyof VitalsForm)[]) out[key] = v[key].trim() === '' ? null : Number(v[key]);
  return out;
}

// ------------------------------------------------------------------ start visit
export function StartVisitPage() {
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  const appointmentId = params.get('appointmentId') || undefined;
  const navigate = useNavigate();
  const cache = useQueryClient();
  const [type, setType] = useState('OUTPATIENT');
  const [doctorId, setDoctorId] = useState('');
  const [reason, setReason] = useState('');
  const [vitals, setVitals] = useState<VitalsForm>({ temperature: '', systolic: '', diastolic: '', pulse: '', oxygen: '', weight: '', height: '' });
  const [validation, setValidation] = useState<string | null>(null);

  const record = useQuery({ queryKey: ['patient', id], queryFn: () => api<PatientRecord>(`/hospital/patients/${id}`) });
  const doctors = useQuery({ queryKey: ['doctors'], queryFn: () => api<DoctorOption[]>('/hospital/doctors') });
  const start = useMutation({
    mutationFn: (body: Record<string, unknown>) => mutate<{ id: string }>(`/hospital/patients/${id}/visits`, 'POST', body),
    onSuccess: (result) => {
      cache.invalidateQueries({ queryKey: ['patient', id] });
      cache.invalidateQueries({ queryKey: ['hospital-dashboard'] });
      cache.invalidateQueries({ queryKey: ['appointments'] });
      navigate(`/visits/${result.id}`);
    }
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    setValidation(null);
    if (!type) { setValidation('Choose the visit type.'); return; }
    if (!reason.trim()) { setValidation('Enter the reason for the visit.'); return; }
    start.mutate({ type, doctorId: doctorId || undefined, reason: reason.trim(), ...vitalsPayload(vitals), appointmentId });
  }

  return (
    <>
      <PageHead title="Start visit" back={{ to: `/patients/${id}`, label: 'Back to patient' }} />
      {record.isPending && <Loading />}
      {record.isError && <ErrorAlert error={record.error} />}
      {record.data && (
        <>
          <PatientBanner patient={record.data.patient} />
          <form onSubmit={submit} noValidate>
            {(validation || start.isError) && <ErrorAlert error={start.isError ? start.error : new Error(validation!)} />}
            <Card title="Intake" icon="clipboard-plus">
              <div className="card__body">
                <div className="form-grid form-grid--2">
                  <Field label="Visit type" required>
                    <select className="select" value={type} onChange={(e) => setType(e.target.value)}>
                      {VISIT_TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  </Field>
                  <Field label="Doctor">
                    <select className="select" value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
                      <option value="">Not assigned</option>
                      {doctors.data?.map((d) => <option key={d.id} value={d.id}>{d.name}{d.specialisation ? `, ${d.specialisation}` : ''}</option>)}
                    </select>
                  </Field>
                  <Field label="Reason for visit" required className="field--full">
                    <textarea className="textarea" value={reason} onChange={(e) => setReason(e.target.value)} rows={3} />
                  </Field>
                </div>
              </div>
            </Card>
            <Card title="Vital signs" icon="heart-pulse">
              <div className="card__body"><VitalsInputs vitals={vitals} setVitals={setVitals} /></div>
            </Card>
            <div className="form-actions" style={{ marginTop: 4 }}>
              <button type="submit" className="btn btn-primary" disabled={start.isPending}><Icon name="check" size={18} /> {start.isPending ? 'Saving…' : 'Save visit'}</button>
              <Link to={`/patients/${id}`} className="btn btn-outline"><Icon name="x" size={18} /> Cancel</Link>
            </div>
            <p className="muted mt-12" style={{ fontSize: 16 }}>After saving, you can upload documents, and a doctor can add prescriptions and lab tests and complete the visit.</p>
          </form>
        </>
      )}
    </>
  );
}

// ------------------------------------------------------------------ visit detail
function ClinicalRecord({ visit }: { visit: VisitRow }) {
  const vitals = visit.vitals;
  return (
    <Card title="Clinical record" icon="clipboard-plus">
      <div className="card__body">
        <div className="row-gap" style={{ gap: 10 }}>
          <Badge tone={visit.status === 'OPEN' ? 'amber' : 'green'}>{visit.statusLabel}</Badge>
          <span style={{ fontWeight: 600 }}>{visit.doctorName ?? 'No doctor assigned'}{visit.doctorSpecialisation ? `, ${visit.doctorSpecialisation}` : ''}</span>
          <span className="muted">Recorded by {visit.recordedByName}, {visit.hospitalName}, {fmtDate(visit.createdAt)}, {fmtTime(visit.createdAt)}</span>
        </div>
        <div className="vitals-row">
          {vitals.temperature !== null && <div><div className="vital__label">Temperature</div><div className="vital__value">{vitals.temperature} °C</div></div>}
          {vitals.systolic !== null && vitals.diastolic !== null && <div><div className="vital__label">Blood pressure</div><div className="vital__value">{vitals.systolic}/{vitals.diastolic} mmHg</div></div>}
          {vitals.pulse !== null && <div><div className="vital__label">Pulse</div><div className="vital__value">{vitals.pulse} bpm</div></div>}
          {vitals.oxygen !== null && <div><div className="vital__label">Oxygen</div><div className="vital__value">{vitals.oxygen}%</div></div>}
          {vitals.weight !== null && <div><div className="vital__label">Weight</div><div className="vital__value">{vitals.weight} kg</div></div>}
          {vitals.height !== null && <div><div className="vital__label">Height</div><div className="vital__value">{vitals.height} cm</div></div>}
        </div>
        <div className="visit-detail-grid">
          <div><div className="visit-field__label">Reason for visit</div><div className="visit-field__value">{visit.reason}</div></div>
          <div><div className="visit-field__label">Diagnosis</div><div className="visit-field__value">{visit.diagnosis || 'Not recorded yet'}</div></div>
          <div><div className="visit-field__label">Examination and notes</div><div className="visit-field__value">{visit.examinationNotes || 'Not recorded'}</div></div>
          <div><div className="visit-field__label">Treatment plan</div><div className="visit-field__value">{visit.treatmentPlan || 'Not recorded'}</div></div>
          <div><div className="visit-field__label">Follow-up</div><div className="visit-field__value">{visit.followUpDate ? fmtDate(visit.followUpDate) : 'Not recorded'}</div></div>
          {visit.status === 'COMPLETED' && visit.completedAt && (
            <div><div className="visit-field__label">Completed</div><div className="visit-field__value">{visit.completedByName ?? 'Staff'}, {fmtDateTime(visit.completedAt)}</div></div>
          )}
        </div>
        {visit.changes.length > 0 && (
          <details style={{ marginTop: 18 }}>
            <summary style={{ cursor: 'pointer', fontWeight: 600, color: 'var(--primary)' }}>Changes to this visit ({visit.changes.length})</summary>
            <div style={{ marginTop: 10 }}>
              {visit.changes.map((c) => (
                <div key={c.id} className="item-meta" style={{ marginBottom: 6 }}>
                  <strong>{c.field}</strong> · {c.userName ?? 'Staff'}, {fmtDateTime(c.at)}{c.oldValue || c.newValue ? ` — “${c.oldValue ?? 'empty'}” → “${c.newValue ?? 'empty'}”` : ''}
                </div>
              ))}
            </div>
          </details>
        )}
      </div>
    </Card>
  );
}

function PrescriptionItem({ rx, editable, visitId }: { rx: RxRow; editable: boolean; visitId: string }) {
  const cache = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ medicine: rx.medicine, dose: rx.dose, frequency: rx.frequency, days: rx.days ? String(rx.days) : '', instructions: rx.instructions ?? '' });
  const [error, setError] = useState<unknown>(null);
  const invalidate = () => cache.invalidateQueries({ queryKey: ['visit', visitId] });
  const stop = useMutation({ mutationFn: (reason: string) => mutate(`/hospital/prescriptions/${rx.id}`, 'PATCH', { action: 'stop', reason }), onSuccess: invalidate, onError: (e) => setError(e) });
  const save = useMutation({ mutationFn: () => mutate(`/hospital/prescriptions/${rx.id}`, 'PATCH', { medicine: form.medicine.trim(), dose: form.dose.trim(), frequency: form.frequency.trim(), days: form.days.trim() === '' ? null : Number(form.days), instructions: form.instructions.trim() }), onSuccess: () => { setEditing(false); invalidate(); }, onError: (e) => setError(e) });
  const stopped = Boolean(rx.stoppedAt);
  return (
    <div className="rx-item">
      <div className="item-row">
        <div style={{ flex: 1, minWidth: 220 }}>
          <div className={`item-title${stopped ? ' voided' : ''}`}>{prescriptionLine(rx)}</div>
          <div className="item-meta">
            {stopped
              ? `Stopped by ${rx.stoppedByName ?? 'staff'}, ${fmtDate(rx.stoppedAt)}${rx.stopReason ? `: ${rx.stopReason}` : ''}. Prescribed by ${rx.prescribedByName ?? 'staff'}, ${fmtDate(rx.createdAt)}.`
              : `${rx.days ? `For ${rx.days} ${rx.days === 1 ? 'day' : 'days'}. ` : 'Ongoing. '}Prescribed by ${rx.prescribedByName ?? 'staff'}, ${fmtDate(rx.createdAt)}`}
          </div>
          {rx.instructions && <div className="item-meta">Instructions: {rx.instructions}</div>}
          {error ? <div style={{ marginTop: 8 }}><ErrorAlert error={error} /></div> : null}
          {editable && !stopped && !editing && (
            <button type="button" className="link-pencil" style={{ marginTop: 5 }} onClick={() => { setError(null); setEditing(true); }}><Icon name="pencil" size={15} /> Edit</button>
          )}
          {editing && (
            <div className="edit-box">
              <div className="form-grid form-grid--4">
                <Field label="Medicine" required><input className="input" value={form.medicine} onChange={(e) => setForm({ ...form, medicine: e.target.value })} /></Field>
                <Field label="Dose" required><input className="input" value={form.dose} onChange={(e) => setForm({ ...form, dose: e.target.value })} /></Field>
                <Field label="How often" required><input className="input" value={form.frequency} onChange={(e) => setForm({ ...form, frequency: e.target.value })} /></Field>
                <Field label="Days"><input className="input" type="number" min={1} value={form.days} onChange={(e) => setForm({ ...form, days: e.target.value })} /></Field>
                <Field label="Instructions" className="field--full"><input className="input" value={form.instructions} onChange={(e) => setForm({ ...form, instructions: e.target.value })} /></Field>
              </div>
              <div className="small-actions">
                <button type="button" className="btn btn-primary btn-sm" style={{ height: 42 }} disabled={save.isPending} onClick={() => { setError(null); save.mutate(); }}><Icon name="check" size={16} /> Save changes</button>
                <button type="button" className="btn btn-outline btn-sm" style={{ height: 42 }} onClick={() => setEditing(false)}>Cancel</button>
              </div>
            </div>
          )}
        </div>
        {editable && !stopped && (
          <button type="button" className="btn btn-danger btn-sm" disabled={stop.isPending}
            onClick={() => { const reason = window.prompt('Why is this medicine being stopped? (optional)'); if (reason !== null) { setError(null); stop.mutate(reason.trim()); } }}>
            <Icon name="ban" size={16} /> Stop
          </button>
        )}
      </div>
    </div>
  );
}

function PrescriptionsSection({ visit, canPrescribe }: { visit: VisitRow; canPrescribe: boolean }) {
  const cache = useQueryClient();
  const [medicine, setMedicine] = useState('');
  const [dose, setDose] = useState('');
  const [frequency, setFrequency] = useState('');
  const [days, setDays] = useState('');
  const [instructions, setInstructions] = useState('');
  const [error, setError] = useState<unknown>(null);
  const [allergyWarning, setAllergyWarning] = useState<string | null>(null);
  const add = useMutation({
    mutationFn: (override: boolean) => mutate(`/hospital/visits/${visit.id}/prescriptions`, 'POST', {
      medicine: medicine.trim(), dose: dose.trim(), frequency: frequency.trim(), days: days.trim() || undefined, instructions: instructions.trim(), overrideAllergyWarning: override
    }),
    onSuccess: () => {
      setMedicine(''); setDose(''); setFrequency(''); setDays(''); setInstructions(''); setAllergyWarning(null);
      cache.invalidateQueries({ queryKey: ['visit', visit.id] });
    },
    onError: (e) => {
      if (e instanceof ApiError && e.code === 'ALLERGY_WARNING') { setAllergyWarning(e.message); setError(null); }
      else { setError(e); setAllergyWarning(null); }
    }
  });
  const canAdd = canPrescribe;

  function submit(event: FormEvent) {
    event.preventDefault();
    setError(null); setAllergyWarning(null);
    if (!medicine.trim() || !dose.trim() || !frequency.trim()) { setError(new Error('Enter the medicine, dose and how often it should be taken.')); return; }
    add.mutate(false);
  }

  return (
    <Card title="Prescriptions" icon="pill">
      {visit.prescriptions.length === 0 && <div className="alert-list-empty">No prescriptions recorded for this visit.</div>}
      {visit.prescriptions.map((rx) => <PrescriptionItem key={rx.id} rx={rx} visitId={visit.id} editable={canPrescribe} />)}
      {canAdd && (
        <form className="nested-form" onSubmit={submit} noValidate>
          <div className="form-grid" style={{ gridTemplateColumns: '1fr 1fr 1fr 0.75fr' }}>
            <Field label="Medicine" required><input className="input" value={medicine} onChange={(e) => setMedicine(e.target.value)} /></Field>
            <Field label="Dose" required help="For example 500 mg."><input className="input" value={dose} onChange={(e) => setDose(e.target.value)} /></Field>
            <Field label="How often" required><input className="input" value={frequency} onChange={(e) => setFrequency(e.target.value)} placeholder="For example Twice a day" /></Field>
            <Field label="Days" help="Leave empty if ongoing."><input className="input" type="number" min={1} value={days} onChange={(e) => setDays(e.target.value)} /></Field>
          </div>
          <div style={{ height: 16 }} />
          <Field label="Instructions"><input className="input" value={instructions} onChange={(e) => setInstructions(e.target.value)} /></Field>
          {Boolean(error) && <div style={{ marginTop: 12 }}><ErrorAlert error={error} /></div>}
          {allergyWarning && (
            <div className="alert-box-inline" role="alert">
              <strong>Allergy warning:</strong> {allergyWarning}
              <div className="small-actions">
                <button type="button" className="btn btn-danger btn-sm" disabled={add.isPending} onClick={() => { setError(null); add.mutate(true); }}>
                  Prescribe anyway
                </button>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setAllergyWarning(null)}>Cancel</button>
              </div>
            </div>
          )}
          <div className="small-actions">
            <button type="submit" className="btn btn-outline" disabled={add.isPending}><Icon name="plus" size={18} /> {add.isPending ? 'Adding…' : 'Add prescription'}</button>
          </div>
        </form>
      )}
    </Card>
  );
}

function TreatmentItem({ row, editable, visitId }: { row: TreatmentRow; editable: boolean; visitId: string }) {
  const cache = useQueryClient();
  const [error, setError] = useState<unknown>(null);
  const voidIt = useMutation({ mutationFn: (reason: string) => mutate(`/hospital/treatments/${row.id}`, 'PATCH', { reason }), onSuccess: () => cache.invalidateQueries({ queryKey: ['visit', visitId] }), onError: (e) => setError(e) });
  const voided = Boolean(row.voidedAt);
  return (
    <div className="tx-item">
      <div className="item-row">
        <div>
          <div className={`item-title${voided ? ' voided' : ''}`}>{row.name}{row.dose ? `, ${row.dose}` : ''}</div>
          <div className="item-meta">
            {row.typeLabel} · Given {fmtDateTime(row.givenAt)} by {row.givenByName ?? 'staff'}
            {voided ? ` · Entered by mistake (${row.voidedByName ?? 'staff'}, ${fmtDate(row.voidedAt)}): ${row.voidReason ?? ''}` : ''}
          </div>
          {row.notes && <div className="item-meta">Notes: {row.notes}</div>}
          {Boolean(error) && <div style={{ marginTop: 8 }}><ErrorAlert error={error} /></div>}
        </div>
        {editable && !voided && (
          <button type="button" className="link-pencil" disabled={voidIt.isPending}
            onClick={() => { const reason = window.prompt('Why is this treatment being marked as entered by mistake?'); if (reason && reason.trim()) { setError(null); voidIt.mutate(reason.trim()); } }}>
            <Icon name="ban" size={15} /> Entered by mistake
          </button>
        )}
      </div>
    </div>
  );
}

function TreatmentsSection({ visit, canRecord, openTreatment }: { visit: VisitRow; canRecord: boolean; openTreatment: boolean }) {
  const me = usePrincipal();
  const cache = useQueryClient();
  const ref = useRef<HTMLDivElement>(null);
  const [type, setType] = useState('');
  const [name, setName] = useState('');
  const [dose, setDose] = useState('');
  const [notes, setNotes] = useState('');
  const [givenAt, setGivenAt] = useState(toLocalInput(new Date()));
  const [givenById, setGivenById] = useState(me.id);
  const [error, setError] = useState<unknown>(null);
  const staff = useQuery({ queryKey: ['staff-options'], queryFn: () => api<StaffOption[]>('/hospital/staff-options'), enabled: openTreatment });
  const add = useMutation({
    mutationFn: () => mutate(`/hospital/visits/${visit.id}/treatments`, 'POST', { type, name: name.trim(), dose: dose.trim(), notes: notes.trim(), givenAt: new Date(givenAt).toISOString(), givenById }),
    onSuccess: () => { setType(''); setName(''); setDose(''); setNotes(''); setError(null); cache.invalidateQueries({ queryKey: ['visit', visit.id] }); },
    onError: (e) => setError(e)
  });
  useEffect(() => {
    if (openTreatment && ref.current) ref.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [openTreatment]);

  function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!type) { setError(new Error('Choose what was given.')); return; }
    if (!name.trim()) { setError(new Error('Enter the medicine or procedure.')); return; }
    if (!givenAt) { setError(new Error('Enter when it was given.')); return; }
    add.mutate();
  }

  return (
    <Card title="Treatments given" icon="syringe">
      <div ref={ref} />
      {visit.treatments.length === 0 && <div className="alert-list-empty">Nothing recorded as given yet.</div>}
      {visit.treatments.map((row) => <TreatmentItem key={row.id} row={row} visitId={visit.id} editable={canRecord} />)}
      {canRecord && (
        <form className="nested-form" onSubmit={submit} noValidate>
          <div className="form-grid form-grid--3">
            <Field label="Type" required>
              <select className="select" value={type} onChange={(e) => setType(e.target.value)}>
                <option value="">Choose</option>
                {TREATMENT_TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </Field>
            <Field label="Medicine or procedure" required><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></Field>
            <Field label="Dose or amount" help="For example 1 g or 500 ml."><input className="input" value={dose} onChange={(e) => setDose(e.target.value)} /></Field>
            <Field label="Time given" required><input className="input" type="datetime-local" value={givenAt} onChange={(e) => setGivenAt(e.target.value)} /></Field>
            <Field label="Given by" required>
              <select className="select" value={givenById} onChange={(e) => setGivenById(e.target.value)}>
                {staff.data?.map((s) => <option key={s.id} value={s.id}>{s.name}{s.roleName ? ` (${s.roleName})` : ''}</option>)}
                {!staff.data?.some((s) => s.id === me.id) && <option value={me.id}>{me.name}</option>}
              </select>
            </Field>
            <Field label="Notes" help="For example how it was given, or any reaction."><input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
          </div>
          {Boolean(error) && <div style={{ marginTop: 12 }}><ErrorAlert error={error} /></div>}
          <div className="small-actions" style={{ marginTop: 18 }}>
            <button type="submit" className="btn btn-outline" disabled={add.isPending}><Icon name="syringe" size={18} /> {add.isPending ? 'Recording…' : 'Record treatment'}</button>
          </div>
        </form>
      )}
    </Card>
  );
}

function LabItem({ lab, editable, visitId }: { lab: LabRow; editable: boolean; visitId: string }) {
  const cache = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ result: lab.result ?? '', unit: lab.unit ?? '', normalRange: lab.normalRange ?? '', abnormal: lab.abnormal });
  const [error, setError] = useState<unknown>(null);
  const save = useMutation({
    mutationFn: () => mutate(`/hospital/lab-tests/${lab.id}/result`, 'PATCH', { result: form.result.trim(), unit: form.unit.trim(), normalRange: form.normalRange.trim(), abnormal: form.abnormal }),
    onSuccess: () => { setEditing(false); cache.invalidateQueries({ queryKey: ['visit', visitId] }); },
    onError: (e) => setError(e)
  });
  return (
    <div className="lab-item">
      <div className="item-row">
        <div style={{ flex: 1 }}>
          <div className="row-gap">
            <span className="item-title">{lab.name}</span>
            {lab.status === 'ORDERED' ? <Badge tone="amber">Waiting for result</Badge> : lab.abnormal ? <Badge tone="red">Abnormal</Badge> : <Badge tone="green">Completed</Badge>}
          </div>
          {lab.status === 'COMPLETED' && (
            <div className="item-title" style={{ marginTop: 4 }}>{lab.result}{lab.unit ? ` ${lab.unit}` : ''}</div>
          )}
          <div className="item-meta">
            {lab.normalRange ? `Normal range: ${lab.normalRange}. ` : ''}Ordered by {lab.orderedByName ?? 'staff'}, {fmtDateTime(lab.orderedAt)}
            {lab.status === 'COMPLETED' && lab.resultedAt ? `. Result by ${lab.resultedByName ?? 'staff'}, ${fmtDateTime(lab.resultedAt)}` : ''}
          </div>
          {Boolean(error) && <div style={{ marginTop: 8 }}><ErrorAlert error={error} /></div>}
          {editable && !editing && (
            <button type="button" className="link-pencil" style={{ marginTop: 5 }} onClick={() => { setError(null); setEditing(true); }}>
              <Icon name="flask" size={15} /> {lab.status === 'ORDERED' ? 'Enter result' : 'Edit result'}
            </button>
          )}
          {editing && (
            <div className="edit-box">
              <div className="form-grid form-grid--3">
                <Field label="Result" required><input className="input" value={form.result} onChange={(e) => setForm({ ...form, result: e.target.value })} placeholder="For example 8.4" /></Field>
                <Field label="Unit"><input className="input" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} placeholder="For example %" /></Field>
                <Field label="Normal range"><input className="input" value={form.normalRange} onChange={(e) => setForm({ ...form, normalRange: e.target.value })} placeholder="For example Below 5.7" /></Field>
              </div>
              <label className="checkbox" style={{ marginTop: 12 }}>
                <input type="checkbox" checked={form.abnormal} onChange={(e) => setForm({ ...form, abnormal: e.target.checked })} /> Mark as abnormal
              </label>
              <div className="small-actions">
                <button type="button" className="btn btn-primary btn-sm" style={{ height: 42 }} disabled={save.isPending || !form.result.trim()} onClick={() => { setError(null); save.mutate(); }}><Icon name="check" size={16} /> Save result</button>
                <button type="button" className="btn btn-outline btn-sm" style={{ height: 42 }} onClick={() => setEditing(false)}>Cancel</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function LabsSection({ visit, canOrder, canResult }: { visit: VisitRow; canOrder: boolean; canResult: boolean }) {
  const cache = useQueryClient();
  const [name, setName] = useState('');
  const [error, setError] = useState<unknown>(null);
  const order = useMutation({
    mutationFn: () => mutate(`/hospital/visits/${visit.id}/lab-tests`, 'POST', { name: name.trim() }),
    onSuccess: () => { setName(''); setError(null); cache.invalidateQueries({ queryKey: ['visit', visit.id] }); },
    onError: (e) => setError(e)
  });
  return (
    <Card title="Lab tests" icon="flask">
      {visit.labTests.length === 0 && <div className="alert-list-empty">No lab tests ordered for this visit.</div>}
      {visit.labTests.map((lab) => <LabItem key={lab.id} lab={lab} visitId={visit.id} editable={canResult} />)}
      {canOrder && (
        <form className="nested-form" onSubmit={(e) => { e.preventDefault(); setError(null); if (name.trim()) order.mutate(); }}>
          {Boolean(error) && <ErrorAlert error={error} />}
          <div className="inline-form">
            <Field label="Test name" required><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="For example Full blood count" /></Field>
            <button type="submit" className="btn btn-outline" disabled={order.isPending || !name.trim()}><Icon name="plus" size={18} /> {order.isPending ? 'Ordering…' : 'Order test'}</button>
          </div>
        </form>
      )}
    </Card>
  );
}

function DocumentItem({ doc, editable, visitId }: { doc: DocumentRow; editable: boolean; visitId: string }) {
  const cache = useQueryClient();
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const removed = Boolean(doc.removedAt);
  const invalidate = () => cache.invalidateQueries({ queryKey: ['visit', visitId] });

  async function open() {
    setError(null);
    try {
      const blob = await apiBlob(`/hospital/documents/${doc.id}/file`);
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank', 'noopener');
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) { setError(e); }
  }

  async function rename() {
    const next = window.prompt('New document name', doc.name);
    if (next === null || !next.trim() || next.trim() === doc.name) return;
    setBusy(true); setError(null);
    try { await mutate(`/hospital/documents/${doc.id}`, 'PATCH', { name: next.trim() }); invalidate(); }
    catch (e) { setError(e); } finally { setBusy(false); }
  }

  async function remove() {
    const reason = window.prompt('Why is this document being removed?');
    if (!reason || !reason.trim()) return;
    setBusy(true); setError(null);
    try { await mutate(`/hospital/documents/${doc.id}`, 'PATCH', { remove: true, reason: reason.trim() }); invalidate(); }
    catch (e) { setError(e); } finally { setBusy(false); }
  }

  return (
    <div className="doc-item">
      <div className="item-row">
        <div>
          <div className={`item-title${removed ? ' voided' : ''}`}>{doc.name}</div>
          <div className="item-meta">
            {doc.fileName} · {formatBytes(doc.size)} · {doc.mimeType} · Uploaded by {doc.uploadedByName ?? 'staff'}, {fmtDateTime(doc.uploadedAt)}
          </div>
          {doc.renamedAt && <div className="item-meta">Renamed by {doc.renamedByName ?? 'staff'}, {fmtDate(doc.renamedAt)}</div>}
          {removed && <div className="item-meta">Removed by {doc.removedByName ?? 'staff'}, {fmtDateTime(doc.removedAt)}: {doc.removedReason ?? ''}</div>}
          {Boolean(error) && <div style={{ marginTop: 8 }}><ErrorAlert error={error} /></div>}
        </div>
        {!removed && (
          <div className="item-actions">
            <button type="button" className="btn-link" onClick={open}><Icon name="eye" size={16} /> View</button>
            {editable && (
              <>
                <button type="button" className="btn-link" onClick={rename} disabled={busy}><Icon name="pencil" size={15} /> Rename</button>
                <button type="button" className="btn-link btn-link--danger" onClick={remove} disabled={busy}><Icon name="trash" size={15} /> Remove</button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function DocumentsSection({ visit, canUpload, canEdit }: { visit: VisitRow; canUpload: boolean; canEdit: boolean }) {
  const cache = useQueryClient();
  const [name, setName] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const activeCount = visit.documents.filter((d) => !d.removedAt).length;
  const canAdd = canUpload && activeCount < 3;

  function pick(event: ChangeEvent<HTMLInputElement>) {
    const next = event.target.files?.[0] ?? null;
    setFile(next);
    if (next && !name) setName(next.name.replace(/\.[^.]+$/, ''));
  }

  async function upload(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!name.trim()) { setError(new Error('Enter a name for the document.')); return; }
    if (!file) { setError(new Error('Choose a file to upload.')); return; }
    if (file.size > 10 * 1024 * 1024) { setError(new Error('Each file must be 10 MB or smaller.')); return; }
    setBusy(true);
    try {
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('The file could not be read.'));
        reader.readAsDataURL(file);
      });
      await mutate(`/hospital/visits/${visit.id}/documents`, 'POST', { name: name.trim(), fileName: file.name, mimeType: file.type, data });
      setName(''); setFile(null);
      const input = document.getElementById('doc-file') as HTMLInputElement | null;
      if (input) input.value = '';
      cache.invalidateQueries({ queryKey: ['visit', visit.id] });
    } catch (e) { setError(e); } finally { setBusy(false); }
  }

  return (
    <Card title="Documents" icon="file-text">
      {visit.documents.length === 0 && <div className="alert-list-empty">No documents uploaded for this visit.</div>}
      {visit.documents.map((doc) => <DocumentItem key={doc.id} doc={doc} visitId={visit.id} editable={canEdit} />)}
      {canUpload && (
        <form className="nested-form" onSubmit={upload} noValidate>
          <div className="nested-form__title">Upload a document</div>
          {activeCount >= 3 && <div className="alert-box-inline">This visit already has 3 active documents. Remove one before uploading another.</div>}
          {canAdd && (
            <>
              <div className="form-grid form-grid--2">
                <Field label="Document name" required><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="For example Chest X-ray" /></Field>
                <Field label="File" required help="JPG, PNG, WebP or PDF, up to 10 MB. Up to 3 documents per visit.">
                  <input id="doc-file" className="input" style={{ paddingTop: 9 }} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={pick} />
                </Field>
              </div>
              {Boolean(error) && <div style={{ marginTop: 12 }}><ErrorAlert error={error} /></div>}
              <div className="small-actions">
                <button type="submit" className="btn btn-outline" disabled={busy}><Icon name="upload" size={18} /> {busy ? 'Uploading…' : 'Upload document'}</button>
              </div>
            </>
          )}
          {!canAdd && Boolean(error) && <div style={{ marginTop: 12 }}><ErrorAlert error={error} /></div>}
        </form>
      )}
    </Card>
  );
}

export function VisitDetailPage() {
  const { id = '' } = useParams();
  const me = usePrincipal();
  const location = useLocation();
  const detail = useQuery({ queryKey: ['visit', id], queryFn: () => api<VisitDetail>(`/hospital/visits/${id}`) });

  if (detail.isPending) return <Loading label="Opening visit…" />;
  if (detail.isError || !detail.data) return <ErrorAlert error={detail.error} />;
  const { visit, patient, capabilities: caps } = detail.data;
  const canEdit = caps.canEditOpen || visit.status === 'COMPLETED' && caps.canDiagnose && caps.ownHospital;
  const openTreatment = Boolean((location.state as { openTreatment?: boolean } | null)?.openTreatment);

  return (
    <>
      <PageHead
        title={`Visit on ${fmtDate(visit.createdAt)}`}
        subtitle={`${visit.hospitalName}, ${visit.typeLabel}`}
        actions={(
          <>
            <Link to={`/patients/${patient.id}`} className="btn btn-outline"><Icon name="clock" size={18} /> Full history</Link>
            {caps.canRecordTreatment && visit.status === 'OPEN' && (
              <a href="#treatments" className="btn btn-outline" onClick={(e) => { e.preventDefault(); document.getElementById('treatments')?.scrollIntoView({ behavior: 'smooth' }); }}>
                <Icon name="syringe" size={18} /> Record treatment
              </a>
            )}
            {canEdit && <Link to={`/visits/${id}/edit`} className="btn btn-primary"><Icon name="pencil" size={17} /> {visit.status === 'OPEN' ? 'Edit visit' : 'Correct visit'}</Link>}
          </>
        )}
      />
      <PatientBanner patient={{ ...patient, alerts: patient.alerts }} />
      <ClinicalRecord visit={visit} />
      {caps.ownHospital && (
        <>
          <PrescriptionsSection visit={visit} canPrescribe={caps.canPrescribe} />
          <div id="treatments"><TreatmentsSection visit={visit} canRecord={caps.canRecordTreatment} openTreatment={openTreatment} /></div>
          <LabsSection visit={visit} canOrder={caps.canOrderLab} canResult={caps.canEnterLabResult} />
          <DocumentsSection visit={visit} canUpload={caps.canUploadDocs} canEdit={caps.canEditDocs} />
        </>
      )}
      {!caps.ownHospital && (
        <div className="alert alert--info">
          <Icon name="info" size={19} />
          <span>This visit was recorded at {visit.hospitalName}. It is read-only for your hospital. {caps.canRecordTreatment || me.permissions.includes('visits.start') ? 'Start a new visit at your hospital to record care.' : ''}</span>
        </div>
      )}
    </>
  );
}

// ------------------------------------------------------------------ edit visit
export function EditVisitPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const cache = useQueryClient();
  const detail = useQuery({ queryKey: ['visit', id], queryFn: () => api<VisitDetail>(`/hospital/visits/${id}`) });
  const doctors = useQuery({ queryKey: ['doctors'], queryFn: () => api<DoctorOption[]>('/hospital/doctors') });

  const [loaded, setLoaded] = useState(false);
  const [type, setType] = useState('OUTPATIENT');
  const [doctorId, setDoctorId] = useState('');
  const [reason, setReason] = useState('');
  const [vitals, setVitals] = useState<VitalsForm>({ temperature: '', systolic: '', diastolic: '', pulse: '', oxygen: '', weight: '', height: '' });
  const [examinationNotes, setExaminationNotes] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [treatmentPlan, setTreatmentPlan] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [validation, setValidation] = useState<string | null>(null);

  useEffect(() => {
    if (!detail.data || loaded) return;
    const v = detail.data.visit;
    setType(v.type); setDoctorId(v.doctorId ?? ''); setReason(v.reason);
    setVitals({
      temperature: v.vitals.temperature?.toString() ?? '', systolic: v.vitals.systolic?.toString() ?? '', diastolic: v.vitals.diastolic?.toString() ?? '',
      pulse: v.vitals.pulse?.toString() ?? '', oxygen: v.vitals.oxygen?.toString() ?? '', weight: v.vitals.weight?.toString() ?? '', height: v.vitals.height?.toString() ?? ''
    });
    setExaminationNotes(v.examinationNotes ?? ''); setDiagnosis(v.diagnosis ?? ''); setTreatmentPlan(v.treatmentPlan ?? '');
    setFollowUpDate(v.followUpDate ? v.followUpDate.slice(0, 10) : '');
    setLoaded(true);
  }, [detail.data, loaded]);

  const save = useMutation({
    mutationFn: (complete: boolean) => mutate(`/hospital/visits/${id}`, 'PATCH', {
      type, doctorId: doctorId || null, reason: reason.trim(), ...vitalsPayload(vitals),
      examinationNotes: examinationNotes.trim(), diagnosis: diagnosis.trim(), treatmentPlan: treatmentPlan.trim(), followUpDate: followUpDate || null, complete
    }),
    onSuccess: () => {
      cache.invalidateQueries({ queryKey: ['visit', id] });
      cache.invalidateQueries({ queryKey: ['patient'] });
      cache.invalidateQueries({ queryKey: ['hospital-dashboard'] });
      navigate(`/visits/${id}`);
    }
  });

  function submit(event: FormEvent, complete: boolean) {
    event.preventDefault();
    setValidation(null);
    if (!reason.trim()) { setValidation('Enter the reason for the visit.'); return; }
    if (complete && !diagnosis.trim()) { setValidation('Enter a diagnosis before completing the visit.'); return; }
    save.mutate(complete);
  }

  if (detail.isPending || detail.isError || !detail.data) {
    return <>{detail.isPending ? <Loading /> : <ErrorAlert error={detail.error} />}</>;
  }
  const { visit, patient, capabilities: caps } = detail.data;
  const canComplete = visit.status === 'OPEN' && caps.canComplete;

  return (
    <>
      <PageHead title={visit.status === 'OPEN' ? 'Edit visit' : 'Correct completed visit'} subtitle={`${visit.hospitalName}, ${visit.typeLabel}`} back={{ to: `/visits/${id}`, label: 'Back to visit' }} />
      <PatientBanner patient={patient} />
      <form onSubmit={(e) => submit(e, false)} noValidate>
        {(validation || save.isError) && <ErrorAlert error={save.isError ? save.error : new Error(validation!)} />}
        <Card title="Visit details" icon="clipboard-plus">
          <div className="card__body">
            <div className="form-grid form-grid--2">
              <Field label="Visit type" required>
                <select className="select" value={type} onChange={(e) => setType(e.target.value)}>
                  {VISIT_TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </Field>
              <Field label="Doctor">
                <select className="select" value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
                  <option value="">Not assigned</option>
                  {doctors.data?.map((d) => <option key={d.id} value={d.id}>{d.name}{d.specialisation ? `, ${d.specialisation}` : ''}</option>)}
                </select>
              </Field>
              <Field label="Reason for visit" required className="field--full">
                <textarea className="textarea" value={reason} onChange={(e) => setReason(e.target.value)} />
              </Field>
            </div>
            <div style={{ height: 22 }} />
            <VitalsInputs vitals={vitals} setVitals={setVitals} />
          </div>
        </Card>
        <Card title="Diagnosis and plan" icon="heart-pulse">
          <div className="card__body">
            <div className="form-grid form-grid--2">
              <Field label="Examination and notes" className="field--full">
                <textarea className="textarea" value={examinationNotes} onChange={(e) => setExaminationNotes(e.target.value)} rows={3} />
              </Field>
              <Field label="Diagnosis"><textarea className="textarea" value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} rows={3} /></Field>
              <Field label="Treatment plan"><textarea className="textarea" value={treatmentPlan} onChange={(e) => setTreatmentPlan(e.target.value)} rows={3} /></Field>
              <Field label="Follow-up date"><input className="input" type="date" value={followUpDate} onChange={(e) => setFollowUpDate(e.target.value)} /></Field>
            </div>
            <div className="form-actions">
              <button type="submit" className="btn btn-primary" disabled={save.isPending}><Icon name="check" size={18} /> {save.isPending ? 'Saving…' : 'Save changes'}</button>
              {canComplete && (
                <button type="button" className="btn btn-outline" disabled={save.isPending} onClick={(e) => submit(e as unknown as FormEvent, true)}>
                  <Icon name="check" size={18} /> Save and complete visit
                </button>
              )}
              <Link to={`/visits/${id}`} className="btn btn-outline"><Icon name="x" size={18} /> Cancel</Link>
            </div>
            {visit.status === 'OPEN' && !caps.canComplete && <p className="muted mt-12" style={{ fontSize: 15 }}>Only a doctor can complete a visit.</p>}
          </div>
        </Card>
      </form>
    </>
  );
}
