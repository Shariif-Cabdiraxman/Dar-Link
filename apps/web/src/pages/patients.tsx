import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertRow, api, DuplicateCandidate, errorMessage, mutate, PatientRecord, PatientSearchResult, PatientCapabilities
} from '../api';
import { usePrincipal } from '../auth';
import {
  fmtDate, fmtDateTime, fmtTime, genderLabel, labSummary, prescriptionLine, vitalsText, visitCardSummary
} from '../format';
import { Icon, LogoMark } from '../icons';
import { Badge, Card, EmptyRow, ErrorAlert, Field, Loading, PageHead, Pagination, PatientBanner, pageSlice } from '../ui';

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

// ------------------------------------------------------------------ patients list
export function PatientsPage() {
  const me = usePrincipal();
  const [name, setName] = useState('');
  const [mother, setMother] = useState('');
  const [query, setQuery] = useState({ fullName: '', motherName: '' });
  const [page, setPage] = useState(1);
  const canRegister = me.permissions.includes('patients.register');
  const results = useQuery({
    queryKey: ['patients', query],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (query.fullName) qs.set('fullName', query.fullName);
      if (query.motherName) qs.set('motherName', query.motherName);
      return api<PatientSearchResult>(`/hospital/patients${qs.toString() ? `?${qs.toString()}` : ''}`);
    }
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    setPage(1);
    setQuery({ fullName: name.trim(), motherName: mother.trim() });
  }

  const cross = results.data?.mode === 'cross-hospital';
  const visibleRows = pageSlice(results.data?.rows, page);

  return (
    <>
      <PageHead
        title="Patients"
        subtitle={cross ? 'Patients found at all hospitals' : 'Patients your hospital has recorded'}
        actions={canRegister ? <Link to="/patients/create" className="btn btn-primary"><Icon name="user-plus" size={18} /> Register patient</Link> : undefined}
      />
      <form className="search-form" onSubmit={submit}>
        <Field
          label="Patient’s full name"
          help="For your own patients the phone, national ID or patient number also works."
        >
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </Field>
        <Field label="Mother’s name" help="Only needed to find a patient of another hospital.">
          <input className="input" value={mother} onChange={(e) => setMother(e.target.value)} />
        </Field>
        <button type="submit" className="btn btn-outline" style={{ marginBottom: 22 }}><Icon name="search" size={18} /> Search</button>
      </form>
      {results.isError && <ErrorAlert error={results.error} />}
      <Card>
        <div className="table-wrap">
          <table className="table table--roomy">
            <thead>
              <tr><th>Patient</th><th>Number</th><th>Born</th><th>Gender</th><th>Phone</th><th>Registered by</th><th>Last visit</th></tr>
            </thead>
            <tbody>
              {results.isPending && <EmptyRow colSpan={7}>Loading patients…</EmptyRow>}
              {results.data && results.data.rows.length === 0 && (
                <EmptyRow colSpan={7}>{cross ? 'No patient was found with that full name and mother’s name.' : 'No patients found.'}</EmptyRow>
              )}
              {visibleRows.map((row) => (
                <tr key={row.id}>
                  <td><Link className="cell-main" to={`/patients/${row.id}`} style={{ maxWidth: 220 }}>{row.fullName}</Link></td>
                  <td className="nowrap">{row.patientNumber}</td>
                  <td className="nowrap">{fmtDate(row.dateOfBirth)}</td>
                  <td>{genderLabel(row.gender)}</td>
                  <td className="nowrap">{row.phone ?? '–'}</td>
                  <td><span className="cell-wrap" style={{ display: 'inline-block', maxWidth: 170 }}>{row.registeredBy}</span></td>
                  <td className="nowrap">{fmtDate(row.lastVisit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination page={page} total={results.data?.rows.length ?? 0} onChange={setPage} />
      </Card>
    </>
  );
}

// ------------------------------------------------------------------ patient form (register / edit)
type PatientFormState = {
  fullName: string; motherName: string; dateOfBirth: string; gender: string; bloodGroup: string; nationalId: string;
  phone: string; city: string; address: string; emergencyContactName: string; emergencyContactPhone: string;
  allergies: string; conditions: string;
};

function PatientFields({ form, setForm }: { form: PatientFormState; setForm: (next: PatientFormState) => void }) {
  const set = (key: keyof PatientFormState) => (event: { target: { value: string } }) => setForm({ ...form, [key]: event.target.value });
  return (
    <div className="form-grid form-grid--2">
      <Field label="Full name" required><input className="input" value={form.fullName} onChange={set('fullName')} autoComplete="off" /></Field>
      <Field label="Mother’s full name" required help="Other hospitals need it to find this patient."><input className="input" value={form.motherName} onChange={set('motherName')} autoComplete="off" /></Field>
      <Field label="Date of birth" required><input className="input" type="date" value={form.dateOfBirth} onChange={set('dateOfBirth')} /></Field>
      <Field label="Gender" required>
        <select className="select" value={form.gender} onChange={set('gender')}>
          <option value="">Choose</option>
          <option value="FEMALE">Female</option>
          <option value="MALE">Male</option>
        </select>
      </Field>
      <Field label="Blood group">
        <select className="select" value={form.bloodGroup} onChange={set('bloodGroup')}>
          <option value="">Not known</option>
          {BLOOD_GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
        </select>
      </Field>
      <Field label="National ID or passport"><input className="input" value={form.nationalId} onChange={set('nationalId')} autoComplete="off" /></Field>
      <Field label="Phone"><input className="input" value={form.phone} onChange={set('phone')} autoComplete="off" /></Field>
      <Field label="City"><input className="input" value={form.city} onChange={set('city')} autoComplete="off" /></Field>
      <Field label="Address"><input className="input" value={form.address} onChange={set('address')} autoComplete="off" /></Field>
      <Field label="Emergency contact name"><input className="input" value={form.emergencyContactName} onChange={set('emergencyContactName')} autoComplete="off" /></Field>
      <Field label="Emergency contact phone"><input className="input" value={form.emergencyContactPhone} onChange={set('emergencyContactPhone')} autoComplete="off" /></Field>
    </div>
  );
}

export function RegisterPatientPage() {
  const navigate = useNavigate();
  const cache = useQueryClient();
  const [form, setForm] = useState<PatientFormState>({
    fullName: '', motherName: '', dateOfBirth: '', gender: '', bloodGroup: '', nationalId: '', phone: '', city: '', address: '',
    emergencyContactName: '', emergencyContactPhone: '', allergies: '', conditions: ''
  });
  const [validation, setValidation] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<DuplicateCandidate[] | null>(null);

  const create = useMutation({
    mutationFn: (ignoreDuplicates: boolean) => mutate<{ id: string; patientNumber: string }>('/hospital/patients', 'POST', {
      fullName: form.fullName.trim(), motherName: form.motherName.trim(), dateOfBirth: form.dateOfBirth, gender: form.gender,
      bloodGroup: form.bloodGroup || null, nationalId: form.nationalId.trim(), phone: form.phone.trim(), city: form.city.trim(),
      address: form.address.trim(), emergencyContactName: form.emergencyContactName.trim(), emergencyContactPhone: form.emergencyContactPhone.trim(),
      allergies: form.allergies, conditions: form.conditions, ignoreDuplicates
    }),
    onSuccess: (result) => {
      cache.invalidateQueries({ queryKey: ['patients'] });
      cache.invalidateQueries({ queryKey: ['hospital-dashboard'] });
      navigate(`/patients/${result.id}`);
    }
  });

  async function checkAndCreate(event: FormEvent) {
    event.preventDefault();
    setValidation(null);
    if (form.fullName.trim().length < 2) { setValidation('Enter the patient’s full name.'); return; }
    if (form.motherName.trim().length < 2) { setValidation('Enter the mother’s full name.'); return; }
    if (!form.dateOfBirth) { setValidation('Enter the date of birth.'); return; }
    if (!form.gender) { setValidation('Choose the gender.'); return; }
    setCandidates(null);
    try {
      const result = await mutate<{ candidates: DuplicateCandidate[] }>('/hospital/patients/duplicates', 'POST', {
        fullName: form.fullName.trim(), motherName: form.motherName.trim(), dateOfBirth: form.dateOfBirth, nationalId: form.nationalId.trim() || undefined
      });
      if (result.candidates.length > 0) {
        setCandidates(result.candidates);
        return;
      }
      create.mutate(false);
    } catch (error) {
      setValidation(errorMessage(error));
    }
  }

  return (
    <>
      <PageHead title="Register patient" subtitle="The system checks whether this patient is already registered at any hospital." />
      <form onSubmit={checkAndCreate} noValidate>
        {(validation || create.isError) && <ErrorAlert error={create.isError ? create.error : new Error(validation!)} />}
        <Card title="Personal details" icon="user">
          <div className="card__body"><PatientFields form={form} setForm={setForm} /></div>
        </Card>
        <Card title="Medical alerts" icon="alert-triangle">
          <div className="card__body">
            <p className="card__intro">Every hospital sees these at the top of the patient’s record.</p>
            <div className="form-grid form-grid--2">
              <Field label="Allergies" help="Medicine, food or other, and the reaction.">
                <textarea className="textarea" value={form.allergies} onChange={(e) => setForm({ ...form, allergies: e.target.value })} placeholder="One allergy per line, for example: Penicillin: rash and swelling" />
              </Field>
              <Field label="Long-term conditions">
                <textarea className="textarea" value={form.conditions} onChange={(e) => setForm({ ...form, conditions: e.target.value })} placeholder="One condition per line, for example: Type 2 diabetes" />
              </Field>
            </div>
            {candidates && candidates.length > 0 && (
              <div className="dup-box" role="alert">
                <h3><Icon name="alert-triangle" size={19} /> Possible existing patient</h3>
                <p className="card__note">Check these records before registering a new patient. A patient should only be registered once.</p>
                {candidates.map((c) => (
                  <div className="dup-item" key={c.id}>
                    <div>
                      <Link className="cell-main" to={`/patients/${c.id}`}>{c.fullName}</Link>
                      <span className="cell-sub">{c.patientNumber} · {genderLabel(c.gender)} · born {fmtDate(c.dateOfBirth)} · mother {c.motherName} · registered by {c.registeredBy}</span>
                    </div>
                    <Link to={`/patients/${c.id}`} className="btn btn-outline btn-sm">Open record</Link>
                  </div>
                ))}
                <div className="form-actions">
                  <button type="button" className="btn btn-outline" onClick={() => setCandidates(null)}>Go back and check</button>
                  <button type="button" className="btn btn-danger" onClick={() => { setCandidates(null); create.mutate(true); }} disabled={create.isPending}>
                    {create.isPending ? 'Registering…' : 'Register as a new patient anyway'}
                  </button>
                </div>
              </div>
            )}
            <div className="form-actions">
              <button type="submit" className="btn btn-primary" disabled={create.isPending}>
                <Icon name="user-plus" size={18} /> {create.isPending ? 'Registering…' : 'Register patient'}
              </button>
              <Link to="/patients" className="btn btn-outline"><Icon name="x" size={18} /> Cancel</Link>
            </div>
          </div>
        </Card>
      </form>
    </>
  );
}

export function EditPatientPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const cache = useQueryClient();
  const record = useQuery({ queryKey: ['patient', id], queryFn: () => api<PatientRecord>(`/hospital/patients/${id}`) });
  const [form, setForm] = useState<PatientFormState | null>(null);
  const [validation, setValidation] = useState<string | null>(null);

  const busy = useMutation({
    mutationFn: (body: Record<string, unknown>) => mutate(`/hospital/patients/${id}`, 'PATCH', body),
    onSuccess: () => {
      cache.invalidateQueries({ queryKey: ['patient', id] });
      cache.invalidateQueries({ queryKey: ['patients'] });
      navigate(`/patients/${id}`);
    }
  });

  function initial(): PatientFormState {
    const p = record.data!.patient;
    return {
      fullName: p.fullName, motherName: p.motherName, dateOfBirth: p.dateOfBirth.slice(0, 10), gender: p.gender, bloodGroup: p.bloodGroup ?? '',
      nationalId: p.nationalId ?? '', phone: p.phone ?? '', city: p.city ?? '', address: p.address ?? '',
      emergencyContactName: p.emergencyContactName ?? '', emergencyContactPhone: p.emergencyContactPhone ?? '', allergies: '', conditions: ''
    };
  }
  const current = form ?? (record.data ? initial() : null);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!current) return;
    setValidation(null);
    if (current.fullName.trim().length < 2) { setValidation('Enter the patient’s full name.'); return; }
    if (current.motherName.trim().length < 2) { setValidation('Enter the mother’s full name.'); return; }
    if (!current.dateOfBirth) { setValidation('Enter the date of birth.'); return; }
    busy.mutate({
      fullName: current.fullName.trim(), motherName: current.motherName.trim(), dateOfBirth: current.dateOfBirth, gender: current.gender,
      bloodGroup: current.bloodGroup || null, nationalId: current.nationalId.trim(), phone: current.phone.trim(), city: current.city.trim(),
      address: current.address.trim(), emergencyContactName: current.emergencyContactName.trim(), emergencyContactPhone: current.emergencyContactPhone.trim()
    });
  }

  return (
    <>
      <PageHead title="Edit patient details" back={{ to: `/patients/${id}`, label: 'Back to patient' }} />
      {record.isPending && <Loading />}
      {record.isError && <ErrorAlert error={record.error} />}
      {record.data && current && (
        <form onSubmit={submit} noValidate>
          {(validation || busy.isError) && <ErrorAlert error={busy.isError ? busy.error : new Error(validation!)} />}
          <Card title="Personal details" icon="user">
            <div className="card__body">
              <PatientFields form={current} setForm={setForm} />
              <div className="form-actions">
                <button type="submit" className="btn btn-primary" disabled={busy.isPending}><Icon name="check" size={18} /> {busy.isPending ? 'Saving…' : 'Save changes'}</button>
                <Link to={`/patients/${id}`} className="btn btn-outline"><Icon name="x" size={18} /> Cancel</Link>
              </div>
            </div>
          </Card>
        </form>
      )}
    </>
  );
}

// ------------------------------------------------------------------ patient record
function AlertItem({ alert, editable, patientId }: { alert: AlertRow; editable: boolean; patientId: string }) {
  const cache = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(alert.text);
  const [error, setError] = useState<unknown>(null);
  const update = useMutation({
    mutationFn: (body: Record<string, unknown>) => mutate(`/hospital/alerts/${alert.id}`, 'PATCH', body),
    onSuccess: () => { setEditing(false); cache.invalidateQueries({ queryKey: ['patient', patientId] }); },
    onError: (e) => setError(e)
  });
  const typeLabel = alert.type === 'ALLERGY' ? 'Allergy' : 'Condition';
  return (
    <div className="alert-item">
      <div className="alert-item__head">
        <Badge tone={alert.type === 'ALLERGY' ? 'pink' : 'gray'}>{typeLabel}</Badge>
        <span className={`alert-item__text${alert.active ? '' : ' voided'}`}>{alert.text}</span>
        {!alert.active && <Badge tone="gray">No longer applies</Badge>}
      </div>
      <div className="alert-item__meta">
        Recorded by {alert.hospitalName}, {alert.recordedByName}, {fmtDate(alert.createdAt)}.
        {!alert.active && alert.endedAt && <> Marked as no longer applies by {alert.endedByName ?? 'staff'}, {fmtDate(alert.endedAt)}.</>}
        {alert.active && alert.previousText && <> Earlier wording: “{alert.previousText}”.</>}
      </div>
      {editable && (
        <div className="alert-item__actions">
          {!editing && (
            <button type="button" className="link-pencil" onClick={() => { setText(alert.text); setEditing(true); setError(null); }}>
              <Icon name="pencil" size={15} /> Edit
            </button>
          )}
          {editing && (
            <div style={{ width: '100%' }}>
              {Boolean(error) && <ErrorAlert error={error} />}
              <div className="inline-form">
                <Field label="Allergy or condition"><input className="input" value={text} onChange={(e) => setText(e.target.value)} /></Field>
                <button type="button" className="btn btn-primary btn-sm" style={{ height: 46 }} disabled={update.isPending} onClick={() => { setError(null); update.mutate({ text: text.trim() }); }}>
                  <Icon name="check" size={16} /> Save
                </button>
                <button type="button" className="btn btn-outline" style={{ height: 46 }} onClick={() => setEditing(false)}>Cancel</button>
              </div>
              <button type="button" className="link-pencil mt-12" style={{ color: '#b42318' }} disabled={update.isPending}
                onClick={() => { setError(null); update.mutate({ active: !alert.active }); }}>
                <Icon name={alert.active ? 'ban' : 'refresh'} size={15} /> {alert.active ? 'Mark as no longer applies' : 'Make active again'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function AddAlertForm({ patientId }: { patientId: string }) {
  const cache = useQueryClient();
  const [type, setType] = useState('ALLERGY');
  const [text, setText] = useState('');
  const add = useMutation({
    mutationFn: (body: { type: string; text: string }) => mutate(`/hospital/patients/${patientId}/allergies`, 'POST', body),
    onSuccess: () => { setText(''); cache.invalidateQueries({ queryKey: ['patient', patientId] }); }
  });
  return (
    <form className="add-panel" onSubmit={(e) => { e.preventDefault(); if (text.trim()) add.mutate({ type, text: text.trim() }); }}>
      {add.isError && <ErrorAlert error={add.error} />}
      <div className="inline-form">
        <Field label={<>Type<span className="req">*</span></>} className="field--full">
          <select className="select" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="ALLERGY">Allergy</option>
            <option value="CONDITION">Long-term condition</option>
          </select>
        </Field>
        <Field label={<>Add an allergy or condition<span className="req">*</span></>}>
          <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="For example Penicillin: rash and swelling" />
        </Field>
        <button type="submit" className="btn btn-outline" disabled={add.isPending || !text.trim()}><Icon name="plus" size={18} /> Add</button>
      </div>
    </form>
  );
}

export function PatientRecordPage({ readOnly = false }: { readOnly?: boolean }) {
  const { id = '' } = useParams();
  const me = usePrincipal();
  const base = readOnly ? '/search/patients' : '/hospital/patients';
  const record = useQuery({ queryKey: ['patient', id, readOnly], queryFn: () => api<PatientRecord>(`${base}/${id}`) });
  const data = record.data;
  const caps: PatientCapabilities | undefined = data?.capabilities;

  if (record.isPending) return <Loading label="Opening patient record…" />;
  if (record.isError || !data) return <ErrorAlert error={record.error} />;
  const p = data.patient;

  return (
    <>
      <PageHead
        title={p.fullName}
        subtitle={`Registered by ${p.registeredByHospitalName} on ${fmtDate(p.registeredAt)}`}
        actions={readOnly ? (
          <Link to={`/find-patient/${id}/print`} className="btn btn-outline"><Icon name="printer" size={18} /> Print or save PDF</Link>
        ) : (
          <>
            <Link to={`/patients/${id}/print`} className="btn btn-outline"><Icon name="printer" size={18} /> Print or save PDF</Link>
            {caps?.canEditDetails && <Link to={`/patients/${id}/edit`} className="btn btn-outline"><Icon name="pencil" size={17} /> Edit details</Link>}
            {caps?.canBookAppointment && <Link to={`/patients/${id}/appointments/create`} className="btn btn-outline"><Icon name="calendar-plus" size={18} /> Book appointment</Link>}
            {caps?.canStartVisit && <Link to={`/patients/${id}/visits/create`} className="btn btn-primary"><Icon name="clipboard-plus" size={18} /> Start visit</Link>}
          </>
        )}
      />
      {readOnly && (
        <div className="alert alert--info"><Icon name="shield-check" size={19} /><span>This record is read-only. You can read it and print it, but not change it.</span></div>
      )}
      <PatientBanner patient={{ ...p, alerts: data.alerts }} />

      <div className="record-grid">
        <Card title="Current medicines" icon="pill">
          <div style={{ paddingBottom: 6 }}>
            {data.currentMedicines.length === 0 && <div className="alert-list-empty">No current medicines recorded.</div>}
            {data.currentMedicines.map((m) => (
              <div className="med-item" key={m.id}>
                <div className="med-item__title">{m.medicine}, {m.dose}, {m.frequency}</div>
                <div className="med-item__meta">{m.hospitalName}, since {fmtDate(m.createdAt)}, ongoing</div>
              </div>
            ))}
          </div>
        </Card>
        <Card title="Contact details" icon="phone">
          <div className="kv-list">
            <div className="kv-row"><span className="kv-row__label">Date of birth</span><span className="kv-row__value">{fmtDate(p.dateOfBirth)}</span></div>
            <div className="kv-row"><span className="kv-row__label">Mother</span><span className="kv-row__value">{p.motherName}</span></div>
            <div className="kv-row"><span className="kv-row__label">National ID</span><span className="kv-row__value">{p.nationalId ?? 'Not recorded'}</span></div>
            <div className="kv-row"><span className="kv-row__label">Phone</span><span className="kv-row__value">{p.phone ?? 'Not recorded'}</span></div>
            <div className="kv-row"><span className="kv-row__label">Address</span><span className="kv-row__value">{[p.address, p.city].filter(Boolean).join(', ') || 'Not recorded'}</span></div>
            <div className="kv-row">
              <span className="kv-row__label">Emergency contact</span>
              <span className="kv-row__value">{p.emergencyContactName ? `${p.emergencyContactName}${p.emergencyContactPhone ? `, ${p.emergencyContactPhone}` : ''}` : 'Not recorded'}</span>
            </div>
          </div>
        </Card>
      </div>

      <Card title="Allergies and long-term conditions" icon="alert-triangle" style={{ marginTop: 22 }}>
        {data.alerts.length === 0 && <div className="alert-list-empty">No allergies or long-term conditions recorded.</div>}
        {data.alerts.map((alert) => (
          <AlertItem key={alert.id} alert={alert} patientId={id} editable={!readOnly && data.editableAlertIds.includes(alert.id) && Boolean(caps?.canManageAlerts)} />
        ))}
        {!readOnly && caps?.canManageAlerts && <AddAlertForm patientId={id} />}
      </Card>

      {caps?.canReadHistory && (
        <>
          <h2 className="section-title" style={{ marginTop: 26 }}>Medical history from all hospitals</h2>
          {data.visits.length === 0 && <div className="card"><div className="table-empty">No visits have been recorded for this patient yet.</div></div>}
          {data.visits.map((visit) => (
            <article className="visit-card" key={visit.id}>
              <div className="visit-head">
                <div>
                  <div className="visit-title-row">
                    <span className="visit-title">{fmtDate(visit.createdAt)}, {visit.hospitalName}</span>
                    <Badge tone="gray">{visit.typeLabel}</Badge>
                    <Badge tone={visit.status === 'OPEN' ? 'amber' : 'green'}>{visit.statusLabel}</Badge>
                  </div>
                  <div className="visit-meta">
                    {visit.doctorName ? `${visit.doctorName}${visit.doctorSpecialisation ? `, ${visit.doctorSpecialisation}` : ''}. ` : 'No doctor assigned. '}
                    Recorded by {visit.recordedByName} at {fmtTime(visit.createdAt)}.
                  </div>
                </div>
                <div className="visit-actions">
                  {!readOnly && caps?.canRecordTreatment && visit.status === 'OPEN' && visit.hospitalId === me.hospitalId && (
                    <Link to={`/visits/${visit.id}`} state={{ openTreatment: true }} className="btn-link"><Icon name="syringe" size={17} /> Record treatment</Link>
                  )}
                  <Link to={readOnly ? `/find-patient/${p.id}/visits/${visit.id}` : `/visits/${visit.id}`} className="btn-link"><Icon name="arrow-right" size={17} /> Open visit</Link>
                </div>
              </div>
              <div className="visit-grid">
                <div><div className="visit-field__label">Complaint</div><div className="visit-field__value">{visit.reason}</div></div>
                <div><div className="visit-field__label">Diagnosis</div><div className="visit-field__value">{visit.diagnosis || 'Not recorded yet'}</div></div>
                <div><div className="visit-field__label">Lab tests</div><div className="visit-field__value">{visitCardSummary(visit)}</div></div>
              </div>
            </article>
          ))}
        </>
      )}
    </>
  );
}

// ------------------------------------------------------------------ print page
export function PrintPage({ readOnly = false }: { readOnly?: boolean }) {
  const { id = '' } = useParams();
  const base = readOnly ? '/search/patients' : '/hospital/patients';
  const record = useQuery({ queryKey: ['patient-print', id, readOnly], queryFn: () => api<PatientRecord>(`${base}/${id}/print`) });
  const me = usePrincipal();

  if (record.isPending) return <div className="print-page"><Loading /></div>;
  if (record.isError || !record.data) return <div className="print-page"><ErrorAlert error={record.error} /></div>;
  const data = record.data;
  const p = data.patient;
  const printedAt = new Date();
  const allergies = data.alerts.filter((a) => a.active && a.type === 'ALLERGY');
  const conditions = data.alerts.filter((a) => a.active && a.type === 'CONDITION');
  const backTo = readOnly ? `/find-patient/${id}` : `/patients/${id}`;
  const history = data.capabilities.canReadHistory;

  return (
    <div className="print-page">
      <div className="print-bar">
        <div className="print-bar__inner">
          <Link to={backTo} className="btn btn-outline"><Icon name="arrow-left" size={18} /> Back to patient</Link>
          <button type="button" className="btn btn-primary" onClick={() => window.print()}><Icon name="printer" size={18} /> Print or save PDF</button>
        </div>
      </div>
      <p className="print-note">To download a PDF, choose “Save as PDF” as the printer in the window that opens.</p>
      <div className="print-sheet">
        <div className="ps-head">
          <div className="ps-brand"><LogoMark size={28} color="#006361" /> DaryeelLink</div>
          <div className="ps-right">
            <strong>{readOnly ? (me.searchAccountName ?? 'Search account') : (me.hospitalName ?? 'DaryeelLink')}</strong>
            Printed {fmtDate(printedAt)}, {fmtTime(printedAt)}<br />By {me.name}
          </div>
        </div>
        <h1 className="ps-name">{p.fullName}</h1>
        <div className="ps-number">Patient number {p.patientNumber}</div>
        <div className="ps-rule" />

        <div className="ps-section">
          <h2 className="ps-section__title">Patient details</h2>
          <div className="ps-grid">
            <div><div className="ps-label">Date of birth</div><div className="ps-value">{fmtDate(p.dateOfBirth)} ({p.age} {p.age === 1 ? 'year' : 'years'})</div></div>
            <div><div className="ps-label">Gender</div><div className="ps-value">{genderLabel(p.gender)}</div></div>
            <div><div className="ps-label">Blood group</div><div className="ps-value">{p.bloodGroup ?? 'Not recorded'}</div></div>
            <div><div className="ps-label">Mother</div><div className="ps-value">{p.motherName}</div></div>
            <div><div className="ps-label">National ID</div><div className="ps-value">{p.nationalId ?? 'Not recorded'}</div></div>
            <div><div className="ps-label">Phone</div><div className="ps-value">{p.phone ?? 'Not recorded'}</div></div>
            <div><div className="ps-label">Address</div><div className="ps-value">{[p.address, p.city].filter(Boolean).join(', ') || 'Not recorded'}</div></div>
            <div><div className="ps-label">Emergency contact</div><div className="ps-value">{p.emergencyContactName ? `${p.emergencyContactName}${p.emergencyContactPhone ? `, ${p.emergencyContactPhone}` : ''}` : 'Not recorded'}</div></div>
            <div><div className="ps-label">Registered by</div><div className="ps-value">{p.registeredByHospitalName}</div></div>
          </div>
        </div>

        <div className="ps-alert-box">
          <div>
            <div className="ps-alert-title">Allergies</div>
            <div className="ps-alert-text">{allergies.length ? allergies.map((a) => a.text).join('; ') : 'None recorded.'}</div>
          </div>
          <div>
            <div className="ps-alert-title">Long-term conditions</div>
            <div className="ps-alert-text">{conditions.length ? conditions.map((a) => a.text).join('; ') : 'None recorded.'}</div>
          </div>
        </div>

        <div className="ps-section">
          <h2 className="ps-section__title">Current medicines</h2>
          {data.currentMedicines.length === 0 && <div className="ps-alert-text">None recorded.</div>}
          {data.currentMedicines.map((m) => (
            <div className="ps-med" key={m.id}>
              {m.medicine}, {m.dose}, {m.frequency}, since {fmtDate(m.createdAt)}, ongoing, {m.hospitalName}
            </div>
          ))}
        </div>

        {history && (
          <div className="ps-section">
            <h2 className="ps-section__title">Medical history from all hospitals</h2>
            {data.visits.length === 0 && <div className="ps-alert-text">No visits recorded.</div>}
            {data.visits.map((visit) => {
              const vitals = vitalsText(visit.vitals);
              const prescribed = visit.prescriptions.filter((rx) => !rx.stoppedAt).map(prescriptionLine).join('; ');
              const stopped = visit.prescriptions.filter((rx) => rx.stoppedAt).map((rx) => `${prescriptionLine(rx)} (stopped: ${rx.stopReason ?? 'no reason given'})`).join('; ');
              const treatments = visit.treatments.filter((t) => !t.voidedAt).map((t) => `${t.name}${t.dose ? `, ${t.dose}` : ''} (${t.typeLabel})`).join('; ');
              return (
                <div className="ps-visit" key={visit.id}>
                  <div className="ps-visit__head">
                    {fmtDate(visit.createdAt)}, {fmtTime(visit.createdAt)}, {visit.hospitalName}, {visit.typeLabel} ({visit.status === 'OPEN' ? 'open' : 'completed'})
                  </div>
                  <div className="ps-visit__sub">
                    {visit.doctorName ? `${visit.doctorName}${visit.doctorSpecialisation ? `, ${visit.doctorSpecialisation}` : ''}` : 'No doctor assigned'}
                  </div>
                  <dl className="ps-visit-grid">
                    <dt>Complaint</dt><dd>{visit.reason}</dd>
                    {vitals && <><dt>Vital signs</dt><dd>{vitals}</dd></>}
                    <dt>Diagnosis</dt><dd>{visit.diagnosis || 'Not recorded yet'}</dd>
                    {visit.examinationNotes && <><dt>Notes</dt><dd>{visit.examinationNotes}</dd></>}
                    {visit.treatmentPlan && <><dt>Treatment plan</dt><dd>{visit.treatmentPlan}</dd></>}
                    {visit.followUpDate && <><dt>Follow-up</dt><dd>{fmtDate(visit.followUpDate)}</dd></>}
                    {prescribed && <><dt>Prescribed</dt><dd>{prescribed}</dd></>}
                    {stopped && <><dt>Stopped medicines</dt><dd>{stopped}</dd></>}
                    {treatments && <><dt>Treatments given</dt><dd>{treatments}</dd></>}
                    <dt>Lab tests</dt><dd>{visit.labTests.length ? visit.labTests.map(labSummary).join('; ') : 'None ordered.'}</dd>
                    {visit.documents.filter((d) => !d.removedAt).length > 0 && <><dt>Documents</dt><dd>{visit.documents.filter((d) => !d.removedAt).map((d) => d.name).join('; ')}</dd></>}
                  </dl>
                </div>
              );
            })}
          </div>
        )}

        {!history && (
          <div className="ps-alert-box" style={{ marginTop: 22 }}>
            <div><div className="ps-alert-title">Medical history</div><div className="ps-alert-text">Not included for this account.</div></div>
          </div>
        )}

        <div className="ps-section" style={{ marginTop: 30, color: 'var(--muted)', fontSize: 14 }}>
          {fmtDateTime(printedAt)} · Opened in DaryeelLink by {me.name}. Every access to this record is logged.
        </div>
      </div>
    </div>
  );
}
