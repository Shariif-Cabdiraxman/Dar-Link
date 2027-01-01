import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, AppointmentRow, AppointmentsResponse, DoctorOption, HospitalDashboard, mutate, PatientRecord } from '../api';
import { usePrincipal } from '../auth';
import { fmtLongDate, fmtShortDateTime, fmtTime, statusLabel } from '../format';
import { Icon, IconName } from '../icons';
import { Badge, Card, EmptyRow, ErrorAlert, Field, Loading, PageHead, Pagination, PatientBanner, pageSlice } from '../ui';

function Stat({ label, value, icon, detail }: { label: string; value: number; icon: IconName; detail: string }) {
  return (
    <div className="stat-card">
      <div className="stat-card__top"><span>{label}</span><Icon name={icon} size={21} /></div>
      <div className="stat-card__value">{value}</div>
      <div className="stat-card__detail">{detail}</div>
    </div>
  );
}

export function HospitalDashboardPage() {
  const me = usePrincipal();
  const navigate = useNavigate();
  const dashboard = useQuery({ queryKey: ['hospital-dashboard'], queryFn: () => api<HospitalDashboard>('/hospital/dashboard') });
  const canRegister = me.permissions.includes('patients.register');
  const canStart = me.permissions.includes('visits.start');

  return (
    <>
      <PageHead
        title="Dashboard"
        subtitle={fmtLongDate(new Date())}
        actions={
          <>
            <Link to="/patients" className="btn btn-outline"><Icon name="search" size={18} /> Find patient</Link>
            {canRegister && <Link to="/patients/create" className="btn btn-primary"><Icon name="user-plus" size={18} /> Register patient</Link>}
          </>
        }
      />
      {dashboard.isPending && <Loading />}
      {dashboard.isError && <ErrorAlert error={dashboard.error} />}
      {dashboard.data && (
        <>
          <div className="stat-grid">
            <Stat label="Open visits" value={dashboard.data.stats.openVisits} icon="clipboard-plus" detail="Currently in care" />
            <Stat label="Visits today" value={dashboard.data.stats.visitsToday} icon="activity" detail="Recorded today" />
            <Stat label="Our patients" value={dashboard.data.stats.ourPatients} icon="users" detail="Registered here" />
            <Stat label="Active doctors" value={dashboard.data.stats.activeDoctors} icon="stethoscope" detail="Care team" />
          </div>

          <div className="dashboard-grid">
          <Card title="Your open visits and unassigned patients" icon="clipboard-plus" headRight={<Badge tone="gray">{dashboard.data.openVisits.length} open</Badge>}>
            <div className="table-wrap">
              <table className="table table--roomy">
                <thead>
                  <tr><th>Patient</th><th>Arrived</th><th>Type</th><th>Reason</th><th>Doctor</th></tr>
                </thead>
                <tbody>
                  {dashboard.data.openVisits.length === 0 && <EmptyRow colSpan={5}>No open visits right now.</EmptyRow>}
                  {dashboard.data.openVisits.map((visit) => (
                    <tr key={visit.id}>
                      <td><Link className="cell-main" to={`/patients/${visit.patientId}`}>{visit.patientName}</Link></td>
                      <td className="nowrap">{fmtShortDateTime(visit.arrivedAt)}</td>
                      <td><Badge tone="gray">{visit.typeLabel}</Badge></td>
                      <td>{visit.reason}</td>
                      <td>{visit.doctorName ?? 'Not assigned'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card title="Appointments still expected today" icon="calendar" headRight={<Badge tone="gray">{dashboard.data.expectedAppointments.length} expected</Badge>}>
            <div className="table-wrap">
              <table className="table table--roomy">
                <thead>
                  <tr><th>Time</th><th>Patient</th><th>Reason</th><th>Doctor</th><th aria-label="Actions" /></tr>
                </thead>
                <tbody>
                  {dashboard.data.expectedAppointments.length === 0 && <EmptyRow colSpan={5}>No appointments are still expected today.</EmptyRow>}
                  {dashboard.data.expectedAppointments.map((appt) => (
                    <tr key={appt.id}>
                      <td className="nowrap">{fmtTime(appt.time)}</td>
                      <td><Link className="cell-main" to={`/patients/${appt.patientId}`}>{appt.patientName}</Link></td>
                      <td>{appt.reason}</td>
                      <td>{appt.doctorName}</td>
                      <td className="td-actions">
                        {canStart && (
                          <button type="button" className="btn-link" onClick={() => navigate(`/patients/${appt.patientId}/visits/create?appointmentId=${appt.id}`)}>
                            <Icon name="clipboard-plus" size={17} /> Start visit
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          </div>
        </>
      )}
    </>
  );
}

// ------------------------------------------------------------------ appointments
export function AppointmentsPage() {
  const me = usePrincipal();
  const [params, setParams] = useSearchParams();
  const [date, setDate] = useState(params.get('date') || new Date().toISOString().slice(0, 10));
  const [doctorId, setDoctorId] = useState('');
  const [applied, setApplied] = useState({ date, doctorId });
  const [page, setPage] = useState(1);
  const canBook = me.permissions.includes('appointments.book');
  const canStart = me.permissions.includes('visits.start');
  const navigate = useNavigate();
  const cache = useQueryClient();

  const doctors = useQuery({ queryKey: ['doctors'], queryFn: () => api<DoctorOption[]>('/hospital/doctors') });
  const appointments = useQuery({
    queryKey: ['appointments', applied.date, applied.doctorId],
    queryFn: () => api<AppointmentsResponse>(`/hospital/appointments?date=${applied.date}${applied.doctorId ? `&doctorId=${applied.doctorId}` : ''}`)
  });
  const setStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'CANCELLED' | 'NO_SHOW' }) => mutate('/hospital/appointments/' + id + '/status', 'PATCH', { status }),
    onSuccess: () => cache.invalidateQueries({ queryKey: ['appointments'] })
  });

  function show(event: FormEvent) {
    event.preventDefault();
    setPage(1);
    setApplied({ date, doctorId });
    setParams(date && applied.date ? { date } : {});
  }

  const visibleAppointments = pageSlice(appointments.data?.rows, page);

  function mark(appt: AppointmentRow, status: 'CANCELLED' | 'NO_SHOW') {
    const verb = status === 'NO_SHOW' ? 'mark as no-show' : 'cancel';
    if (window.confirm(`Are you sure you want to ${verb} the ${fmtTime(appt.time)} appointment for ${appt.patientName}?`)) {
      setStatus.mutate({ id: appt.id, status });
    }
  }

  return (
    <>
      <PageHead
        title="Appointments"
        subtitle={fmtLongDate(applied.date)}
        actions={<Link to="/patients" className="btn btn-primary"><Icon name="search" size={18} /> Find patient to book</Link>}
      />
      <form className="filter-bar" onSubmit={show}>
        <Field label="Date"><input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Doctor">
          <select className="select" value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
            <option value="">All doctors</option>
            {doctors.data?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </Field>
        <button type="submit" className="btn btn-outline"><Icon name="calendar" size={18} /> Show</button>
      </form>
      {setStatus.isError && <ErrorAlert error={setStatus.error} />}
      <Card>
        <div className="table-wrap">
          <table className="table table--roomy">
            <thead>
              <tr><th>Time</th><th>Patient</th><th>Phone</th><th>Reason</th><th>Doctor</th><th>Status</th><th aria-label="Actions" /></tr>
            </thead>
            <tbody>
              {appointments.isPending && <EmptyRow colSpan={7}>Loading appointments…</EmptyRow>}
              {appointments.isError && <EmptyRow colSpan={7}>{'Could not load appointments.'}</EmptyRow>}
              {appointments.data && appointments.data.rows.length === 0 && <EmptyRow colSpan={7}>No appointments on this day.</EmptyRow>}
              {visibleAppointments.map((appt) => {
                const scheduled = appt.status === 'SCHEDULED';
                return (
                  <tr key={appt.id}>
                    <td className="nowrap">{fmtTime(appt.time)}</td>
                    <td><Link className="cell-main" to={`/patients/${appt.patientId}`}>{appt.patientName}</Link></td>
                    <td className="nowrap">{appt.phone ?? '–'}</td>
                    <td className="cell-wrap" style={{ maxWidth: 150 }}>{appt.reason}</td>
                    <td className="cell-wrap" style={{ maxWidth: 150 }}>{appt.doctorName}</td>
                    <td>
                      <Badge tone={appt.status === 'SCHEDULED' ? 'amber' : appt.status === 'ARRIVED' ? 'green' : 'gray'}>{statusLabel(appt.status)}</Badge>
                    </td>
                    <td className="td-actions">
                      {scheduled && canStart && (
                        <button type="button" className="btn-link" onClick={() => navigate(`/patients/${appt.patientId}/visits/create?appointmentId=${appt.id}`)}>
                          <Icon name="clipboard-plus" size={17} /> Start visit
                        </button>
                      )}
                      {scheduled && canBook && (
                        <>
                          <button type="button" className="btn-link" onClick={() => mark(appt, 'NO_SHOW')} disabled={setStatus.isPending}>
                            <Icon name="user-x" size={17} /> No-show
                          </button>
                          <button type="button" className="btn-link btn-link--danger" onClick={() => mark(appt, 'CANCELLED')} disabled={setStatus.isPending} aria-label={`Cancel appointment for ${appt.patientName}`} title="Cancel appointment">
                            <Icon name="x" size={18} />
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Pagination page={page} total={appointments.data?.rows.length ?? 0} onChange={setPage} />
      </Card>
    </>
  );
}

export function BookAppointmentPage({ patientId: patientIdProp }: { patientId?: string }) {
  const params = useParams();
  const patientId = patientIdProp ?? params.id ?? '';
  const navigate = useNavigate();
  const cache = useQueryClient();
  const [doctorId, setDoctorId] = useState('');
  const [when, setWhen] = useState('');
  const [reason, setReason] = useState('');
  const [validation, setValidation] = useState<string | null>(null);
  const record = useQuery({ queryKey: ['patient', patientId], queryFn: () => api<PatientRecord>(`/hospital/patients/${patientId}`) });
  const doctors = useQuery({ queryKey: ['doctors'], queryFn: () => api<DoctorOption[]>('/hospital/doctors') });
  const book = useMutation({
    mutationFn: (body: { doctorId: string; scheduledAt: string; reason: string }) => mutate<{ id: string }>(`/hospital/patients/${patientId}/appointments`, 'POST', body),
    onSuccess: () => {
      cache.invalidateQueries({ queryKey: ['appointments'] });
      cache.invalidateQueries({ queryKey: ['hospital-dashboard'] });
      navigate('/appointments');
    }
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    setValidation(null);
    if (!doctorId) { setValidation('Choose a doctor.'); return; }
    if (!when) { setValidation('Choose a date and time.'); return; }
    if (!reason.trim()) { setValidation('Enter the reason for the appointment.'); return; }
    book.mutate({ doctorId, scheduledAt: new Date(when).toISOString(), reason: reason.trim() });
  }

  return (
    <>
      <PageHead title="Book appointment" back={{ to: record.data ? `/patients/${patientId}` : '/patients', label: record.data ? `Back to ${record.data.patient.fullName}` : 'Back to patients' }} />
      {record.data && <PatientBanner patient={record.data.patient} />}
      {record.isPending && <Loading />}
      {record.isError && <ErrorAlert error={record.error} />}
      {record.data && (
        <Card title="Appointment" icon="calendar-plus">
          <form className="card__body" onSubmit={submit} noValidate>
            {(validation || book.isError) && <ErrorAlert error={book.isError ? book.error : new Error(validation!)} />}
            <div className="form-grid form-grid--2">
              <Field label="Doctor" required>
                <select className="select" value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
                  <option value="">Choose a doctor</option>
                  {doctors.data?.map((d) => <option key={d.id} value={d.id}>{d.name}{d.specialisation ? `, ${d.specialisation}` : ''}</option>)}
                </select>
              </Field>
              <Field label="Date and time" required>
                <input className="input" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
              </Field>
              <Field label="Reason" required className="field--full">
                <input className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="For example Follow-up review" />
              </Field>
            </div>
            <div className="form-actions">
              <button type="submit" className="btn btn-primary" disabled={book.isPending}>
                <Icon name="check" size={18} /> {book.isPending ? 'Booking…' : 'Book appointment'}
              </button>
              <Link to={`/patients/${patientId}`} className="btn btn-outline"><Icon name="x" size={18} /> Cancel</Link>
            </div>
          </form>
        </Card>
      )}
    </>
  );
}
