import { FormEvent, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { api, mutate, PatientRecord, SearchFindRow } from '../api';
import { fmtDate, fmtDateTime, genderLabel, labSummary, prescriptionLine, vitalsText } from '../format';
import { Icon } from '../icons';
import { Badge, Card, ErrorAlert, Field, Loading, PageHead, Pagination, PatientBanner, pageSlice } from '../ui';

export function FindPatientPage() {
  const [fullName, setFullName] = useState('');
  const [motherName, setMotherName] = useState('');
  const [validation, setValidation] = useState<string | null>(null);
  const [rows, setRows] = useState<SearchFindRow[] | null>(null);
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setValidation(null); setError(null);
    const name = fullName.trim();
    const mother = motherName.trim();
    if (name.split(/\s+/).filter(Boolean).length < 2) { setValidation('Enter at least two of the patient’s names, spelled in full.'); return; }
    if (mother.split(/\s+/).filter(Boolean).length < 1) { setValidation('Enter the mother’s name.'); return; }
    setBusy(true);
    try {
      const result = await mutate<{ rows: SearchFindRow[] }>('/search/find', 'POST', { fullName: name, motherName: mother });
      setPage(1);
      setRows(result.rows);
    } catch (e) { setError(e); } finally { setBusy(false); }
  }

  return (
    <>
      <PageHead title="Find a patient" subtitle="Search all hospitals with the patient’s full name and mother’s name." />
      <div className="card" style={{ maxWidth: 840 }}>
        <form className="card__body" onSubmit={submit} noValidate style={{ padding: '24px 28px 28px' }}>
          {Boolean(validation || error) && <ErrorAlert error={validation ? new Error(validation) : error} />}
          <Field label="Patient’s full name" required help="At least two of the patient’s names, spelled in full.">
            <div className="input-wrap">
              <Icon name="user" size={19} className="input-leading" />
              <input className="input input--with-icon" style={{ height: 52 }} value={fullName} onChange={(e) => setFullName(e.target.value)} autoFocus autoComplete="off" />
            </div>
          </Field>
          <div style={{ height: 20 }} />
          <Field label="Mother’s name" required>
            <div className="input-wrap">
              <Icon name="user" size={19} className="input-leading" />
              <input className="input input--with-icon" style={{ height: 52 }} value={motherName} onChange={(e) => setMotherName(e.target.value)} autoComplete="off" />
            </div>
          </Field>
          <div style={{ marginTop: 22 }}>
            <button type="submit" className="btn btn-primary" disabled={busy}><Icon name="search" size={19} /> {busy ? 'Searching…' : 'Find patient'}</button>
          </div>
        </form>
      </div>
      <div className="row-gap" style={{ marginTop: 22, color: 'var(--primary)', fontWeight: 600 }}>
        <Icon name="shield-check" size={18} /> <span>Records are read-only. DaryeelLink logs every record you open.</span>
      </div>

      {rows && (
        <div style={{ marginTop: 26 }}>
          {rows.length === 0 ? (
            <div className="card"><div className="table-empty">No patient was found with that full name and mother’s name. Check the spelling, or ask the patient to confirm their mother’s full name.</div></div>
          ) : (
            <>
              <h2 className="section-title" style={{ marginTop: 0 }}>{rows.length === 1 ? '1 patient found' : `${rows.length} patients found`}</h2>
              <Card>
                <div className="table-wrap">
                  <table className="table table--roomy">
                    <thead><tr><th>Patient</th><th>Number</th><th>Born</th><th>Gender</th><th>Mother</th><th>Registered by</th></tr></thead>
                    <tbody>
                      {pageSlice(rows, page).map((row) => (
                        <tr key={row.id}>
                          <td><Link className="cell-main" to={`/find-patient/${row.id}`}>{row.fullName}</Link></td>
                          <td className="nowrap">{row.patientNumber}</td>
                          <td className="nowrap">{fmtDate(row.dateOfBirth)}</td>
                          <td>{genderLabel(row.gender)}</td>
                          <td>{row.motherName}</td>
                          <td>{row.registeredBy}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination page={page} total={rows.length} onChange={setPage} />
              </Card>
            </>
          )}
        </div>
      )}
    </>
  );
}

// ------------------------------------------------------------------ read-only visit (search account)
export function SearchVisitPage() {
  const { patientId = '', visitId = '' } = useParams();
  const record = useQuery({ queryKey: ['search-patient', patientId], queryFn: () => api<PatientRecord>(`/search/patients/${patientId}`) });
  if (record.isPending) return <Loading />;
  if (record.isError || !record.data) return <ErrorAlert error={record.error} />;
  const visit = record.data.visits.find((v) => v.id === visitId);
  if (!visit) return <div className="alert alert--warning"><Icon name="alert-triangle" size={19} /><span>That visit was not found in this patient’s record.</span></div>;
  const p = { ...record.data.patient, alerts: record.data.alerts };
  return (
    <>
      <PageHead
        title={`Visit on ${fmtDate(visit.createdAt)}`}
        subtitle={`${visit.hospitalName}, ${visit.typeLabel}`}
        back={{ to: `/find-patient/${patientId}`, label: `Back to ${p.fullName}` }}
      />
      <PatientBanner patient={p} />
      <Card title="Clinical record" icon="clipboard-plus">
        <div className="card__body">
          <div className="row-gap">
            <Badge tone={visit.status === 'OPEN' ? 'amber' : 'green'}>{visit.statusLabel}</Badge>
            <span style={{ fontWeight: 600 }}>{visit.doctorName ?? 'No doctor assigned'}{visit.doctorSpecialisation ? `, ${visit.doctorSpecialisation}` : ''}</span>
            <span className="muted">Recorded by {visit.recordedByName}, {visit.hospitalName}, {fmtDate(visit.createdAt)}, {fmtDate(visit.createdAt) && new Date(visit.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })}</span>
          </div>
          {vitalsText(visit.vitals) && <div className="vitals-row" style={{ marginBottom: 14 }}><div><div className="vital__label">Vital signs</div><div className="vital__value" style={{ fontSize: 16.5 }}>{vitalsText(visit.vitals)}</div></div></div>}
          <div className="visit-detail-grid">
            <div><div className="visit-field__label">Reason for visit</div><div className="visit-field__value">{visit.reason}</div></div>
            <div><div className="visit-field__label">Diagnosis</div><div className="visit-field__value">{visit.diagnosis || 'Not recorded yet'}</div></div>
            <div><div className="visit-field__label">Examination and notes</div><div className="visit-field__value">{visit.examinationNotes || 'Not recorded'}</div></div>
            <div><div className="visit-field__label">Treatment plan</div><div className="visit-field__value">{visit.treatmentPlan || 'Not recorded'}</div></div>
            <div><div className="visit-field__label">Follow-up</div><div className="visit-field__value">{visit.followUpDate ? fmtDate(visit.followUpDate) : 'Not recorded'}</div></div>
          </div>
        </div>
      </Card>
      <Card title="Prescriptions" icon="pill">
        {visit.prescriptions.length === 0 && <div className="alert-list-empty">No prescriptions recorded for this visit.</div>}
        {visit.prescriptions.map((rx) => (
          <div className="rx-item" key={rx.id}>
            <div className={`item-title${rx.stoppedAt ? ' voided' : ''}`}>{prescriptionLine(rx)}</div>
            <div className="item-meta">
              {rx.stoppedAt ? `Stopped by ${rx.stoppedByName ?? 'staff'}, ${fmtDate(rx.stoppedAt)}${rx.stopReason ? `: ${rx.stopReason}` : ''}. ` : rx.days ? `For ${rx.days} days. ` : 'Ongoing. '}
              Prescribed by {rx.prescribedByName ?? 'staff'}, {fmtDate(rx.createdAt)}
            </div>
            {rx.instructions && <div className="item-meta">Instructions: {rx.instructions}</div>}
          </div>
        ))}
      </Card>
      <Card title="Treatments given" icon="syringe">
        {visit.treatments.length === 0 && <div className="alert-list-empty">Nothing recorded as given.</div>}
        {visit.treatments.map((t) => (
          <div className="tx-item" key={t.id}>
            <div className={`item-title${t.voidedAt ? ' voided' : ''}`}>{t.name}{t.dose ? `, ${t.dose}` : ''}</div>
            <div className="item-meta">{t.typeLabel} · Given {fmtDateTime(t.givenAt)} by {t.givenByName ?? 'staff'}{t.voidedAt ? ` · Entered by mistake: ${t.voidReason ?? ''}` : ''}</div>
            {t.notes && <div className="item-meta">Notes: {t.notes}</div>}
          </div>
        ))}
      </Card>
      <Card title="Lab tests" icon="flask">
        {visit.labTests.length === 0 && <div className="alert-list-empty">No lab tests ordered.</div>}
        {visit.labTests.map((lab) => (
          <div className="lab-item" key={lab.id}>
            <div className="row-gap">
              <span className="item-title">{lab.name}</span>
              {lab.status === 'ORDERED' ? <Badge tone="amber">Waiting for result</Badge> : lab.abnormal ? <Badge tone="red">Abnormal</Badge> : <Badge tone="green">Completed</Badge>}
            </div>
            <div className="item-meta">
              {labSummary(lab)}. Ordered by {lab.orderedByName ?? 'staff'}, {fmtDateTime(lab.orderedAt)}{lab.resultedAt ? `; result by ${lab.resultedByName ?? 'staff'}, ${fmtDateTime(lab.resultedAt)}` : ''}
            </div>
          </div>
        ))}
      </Card>
      <Card title="Documents" icon="file-text">
        {visit.documents.length === 0 && <div className="alert-list-empty">No documents for this visit.</div>}
        {visit.documents.map((doc) => (
          <div className="doc-item" key={doc.id}>
            <div className={`item-title${doc.removedAt ? ' voided' : ''}`}>{doc.name}</div>
            <div className="item-meta">{doc.fileName} · Uploaded by {doc.uploadedByName ?? 'staff'}, {fmtDateTime(doc.uploadedAt)}{doc.removedAt ? ` · Removed: ${doc.removedReason ?? ''}` : ''}</div>
          </div>
        ))}
      </Card>
      {visit.changes.length > 0 && (
        <Card title="Changes to this visit" icon="clock">
          <div className="card__body">
            {visit.changes.map((c) => (
              <div key={c.id} className="item-meta" style={{ marginBottom: 6 }}>
                <strong>{c.field}</strong> · {c.userName ?? 'Staff'}, {fmtDateTime(c.at)}{c.oldValue || c.newValue ? ` — “${c.oldValue ?? 'empty'}” → “${c.newValue ?? 'empty'}”` : ''}
              </div>
            ))}
          </div>
        </Card>
      )}
    </>
  );
}
