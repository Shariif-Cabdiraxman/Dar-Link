import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ActivityRow, api, HospitalDetail, HospitalListRow, mutate, PlatformDashboard, SearchAccountDetail, SearchAccountRow
} from '../api';
import { fmtDate, fmtDateTime, planLabel } from '../format';
import { Icon, IconName } from '../icons';
import { ActivityTable } from './admin';
import { Badge, Card, EmptyRow, ErrorAlert, Field, Loading, PageHead, Pagination, PasswordInput, pageSlice } from '../ui';

function Stat({ label, value, icon, detail }: { label: string; value: number; icon: IconName; detail: string }) {
  return (
    <div className="stat-card">
      <div className="stat-card__top"><span>{label}</span><Icon name={icon} size={21} /></div>
      <div className="stat-card__value">{value}</div>
      <div className="stat-card__detail">{detail}</div>
    </div>
  );
}

// ------------------------------------------------------------------ platform dashboard
export function PlatformDashboardPage() {
  const dashboard = useQuery({ queryKey: ['admin-dashboard'], queryFn: () => api<PlatformDashboard>('/admin/dashboard') });
  return (
    <>
      <PageHead
        title="Dashboard"
        subtitle="All hospitals on DaryeelLink"
        actions={<Link to="/admin/hospitals/create" className="btn btn-primary"><Icon name="plus" size={18} /> Register hospital</Link>}
      />
      {dashboard.isPending && <Loading />}
      {dashboard.isError && <ErrorAlert error={dashboard.error} />}
      {dashboard.data && (
        <>
          <div className="stat-grid">
            <Stat label="Active hospitals" value={dashboard.data.stats.activeHospitals} icon="hospital" detail="Participating facilities" />
            <Stat label="Doctors" value={dashboard.data.stats.doctors} icon="stethoscope" detail="Across facilities" />
            <Stat label="Patients" value={dashboard.data.stats.patients} icon="users" detail="Shared records" />
            <Stat label="Visits this month" value={dashboard.data.stats.visitsThisMonth} icon="activity" detail="Recorded this month" />
          </div>
          <div className="dashboard-grid">
          <Card title="Needs attention" icon="alert-triangle">
            <div className="table-wrap">
              <table className="table table--roomy">
                <thead><tr><th>Hospital</th><th>City</th><th>Issue</th><th aria-label="Actions" /></tr></thead>
                <tbody>
                  {dashboard.data.needsAttention.length === 0 && <EmptyRow colSpan={4}>Nothing needs attention right now.</EmptyRow>}
                  {dashboard.data.needsAttention.map((row) => (
                    <tr key={row.id}>
                      <td><span className="cell-main">{row.name}</span></td>
                      <td>{row.city}</td>
                      <td><Badge tone={row.tone === 'danger' ? 'red' : 'amber'}>{row.issue}</Badge></td>
                      <td className="td-actions"><Link to={`/admin/hospitals/${row.id}`} className="btn-link"><Icon name="pencil" size={16} /> Manage</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          <Card title="Visits by hospital this month" icon="activity">
            <div className="table-wrap">
              <table className="table table--roomy">
                <thead><tr><th>Hospital</th><th>City</th><th>Visits</th></tr></thead>
                <tbody>
                  {dashboard.data.visitsByHospital.length === 0 && <EmptyRow colSpan={3}>No visits have been recorded this month.</EmptyRow>}
                  {dashboard.data.visitsByHospital.map((row) => (
                    <tr key={row.id}>
                      <td><Link className="cell-main" to={`/admin/hospitals/${row.id}`}>{row.name}</Link></td>
                      <td>{row.city}</td>
                      <td>{row.visits}</td>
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

// ------------------------------------------------------------------ hospitals list
export function HospitalsPage() {
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const hospitals = useQuery({ queryKey: ['admin-hospitals', query], queryFn: () => api<HospitalListRow[]>(`/admin/hospitals${query ? `?search=${encodeURIComponent(query)}` : ''}`) });
  const visibleHospitals = pageSlice(hospitals.data, page);
  return (
    <>
      <PageHead
        title="Hospitals"
        actions={<Link to="/admin/hospitals/create" className="btn btn-primary"><Icon name="plus" size={18} /> Register hospital</Link>}
      />
      <form className="filter-bar" onSubmit={(e) => { e.preventDefault(); setPage(1); setQuery(search.trim()); }}>
        <Field label="Search by name, code or city" className="field--wide">
          <input className="input" value={search} onChange={(e) => setSearch(e.target.value)} />
        </Field>
        <button type="submit" className="btn btn-outline"><Icon name="search" size={18} /> Search</button>
      </form>
      {hospitals.isError && <ErrorAlert error={hospitals.error} />}
      <Card>
        <div className="table-wrap">
          <table className="table table--roomy">
            <thead>
              <tr><th>Hospital</th><th>City</th><th>Status</th><th>Plan</th><th>Subscription ends</th><th>Accounts</th><th>Patients registered</th><th>Visits</th></tr>
            </thead>
            <tbody>
              {hospitals.isPending && <EmptyRow colSpan={8}>Loading hospitals…</EmptyRow>}
              {hospitals.data && hospitals.data.length === 0 && <EmptyRow colSpan={8}>No hospitals match that search.</EmptyRow>}
              {visibleHospitals.map((h) => (
                <tr key={h.id}>
                  <td><Link className="cell-main" to={`/admin/hospitals/${h.id}`}>{h.name}</Link><span className="cell-sub">{h.code}</span></td>
                  <td className="nowrap">{h.city}</td>
                  <td><Badge tone={h.status === 'Active' ? 'green' : h.status === 'Expired' ? 'red' : 'amber'}>{h.status}</Badge></td>
                  <td>{planLabel(h.plan)}</td>
                  <td className="nowrap">{fmtDate(h.subscriptionEnds, 'No end date')}</td>
                  <td>{h.accounts}</td>
                  <td>{h.patients}</td>
                  <td>{h.visits}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination page={page} total={hospitals.data?.length ?? 0} onChange={setPage} />
      </Card>
    </>
  );
}

// ------------------------------------------------------------------ hospital form
type HospitalFormState = {
  name: string; code: string; phone: string; email: string; city: string; address: string;
  plan: string; subscriptionEnds: string; active: boolean;
  adminName: string; adminEmail: string; adminPassword: string;
};

const PLANS: [string, string][] = [['TRIAL', 'Trial, 10 accounts'], ['BASIC', 'Basic, 50 accounts'], ['PREMIUM', 'Premium, unlimited']];

function HospitalFields({ form, setForm, creating }: { form: HospitalFormState; setForm: (next: HospitalFormState) => void; creating: boolean }) {
  const set = (key: keyof HospitalFormState) => (event: { target: { value: string } }) => setForm({ ...form, [key]: event.target.value });
  return (
    <>
      <Card title="Hospital" icon="hospital">
        <div className="card__body">
          <div className="form-grid form-grid--2">
            <Field label="Name" required><input className="input" value={form.name} onChange={set('name')} autoComplete="off" /></Field>
            <Field label="Short code" required help="Unique, for example BNR-01."><input className="input" value={form.code} onChange={set('code')} autoComplete="off" /></Field>
            <Field label="Phone" required><input className="input" value={form.phone} onChange={set('phone')} autoComplete="off" /></Field>
            <Field label="Email"><input className="input" type="email" value={form.email} onChange={set('email')} autoComplete="off" /></Field>
            <Field label="City" required><input className="input" value={form.city} onChange={set('city')} autoComplete="off" /></Field>
            <Field label="Address"><input className="input" value={form.address} onChange={set('address')} autoComplete="off" /></Field>
          </div>
        </div>
      </Card>
      <Card title="Subscription and access" icon="key">
        <div className="card__body">
          <div className="form-grid form-grid--3">
            <Field label="Plan" required>
              <select className="select" value={form.plan} onChange={set('plan')}>
                {PLANS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </Field>
            <Field label="Subscription ends" help="Leave empty for no end date.">
              <input className="input" type="date" value={form.subscriptionEnds} onChange={set('subscriptionEnds')} />
            </Field>
            <Field label="Access" required help="Suspending signs everyone at the hospital out.">
              <select className="select" value={form.active ? 'active' : 'suspended'} onChange={(e) => setForm({ ...form, active: e.target.value === 'active' })}>
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
              </select>
            </Field>
          </div>
        </div>
      </Card>
      {creating && (
        <Card title="Hospital administrator" icon="user">
          <div className="card__body">
            <p className="card__intro">This person will register the hospital’s doctors and staff. They choose their own password the first time they sign in.</p>
            <div className="form-grid form-grid--3">
              <Field label="Name" required><input className="input" value={form.adminName} onChange={set('adminName')} autoComplete="off" /></Field>
              <Field label="Email" required><input className="input" type="email" value={form.adminEmail} onChange={set('adminEmail')} autoComplete="off" /></Field>
              <Field label="Temporary password" required help="At least 8 characters, with letters and numbers.">
                <PasswordInput value={form.adminPassword} onChange={(v) => setForm({ ...form, adminPassword: v })} autoComplete="new-password" />
              </Field>
            </div>
          </div>
        </Card>
      )}
    </>
  );
}

function validateHospital(form: HospitalFormState, creating: boolean): string | null {
  if (form.name.trim().length < 2) return 'Enter the hospital name.';
  if (form.code.trim().length < 2) return 'Enter a short code, for example BNR-01.';
  if (form.phone.trim().length < 3) return 'Enter the hospital’s phone number.';
  if (form.city.trim().length < 2) return 'Enter the city.';
  if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) return 'Enter a valid email address for the hospital.';
  if (!form.plan) return 'Choose a plan.';
  if (creating) {
    if (form.adminName.trim().length < 2) return 'Enter the administrator’s name.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.adminEmail.trim())) return 'Enter a valid email address for the administrator.';
    if (form.adminPassword.length < 8 || !/[A-Za-z]/.test(form.adminPassword) || !/[0-9]/.test(form.adminPassword)) return 'The temporary password needs at least 8 characters, with letters and numbers.';
  }
  return null;
}

export function CreateHospitalPage() {
  const navigate = useNavigate();
  const cache = useQueryClient();
  const [form, setForm] = useState<HospitalFormState>({
    name: '', code: '', phone: '', email: '', city: '', address: '', plan: 'TRIAL', subscriptionEnds: '', active: true, adminName: '', adminEmail: '', adminPassword: ''
  });
  const [validation, setValidation] = useState<string | null>(null);
  const create = useMutation({
    mutationFn: (body: Record<string, unknown>) => mutate<{ id: string }>('/admin/hospitals', 'POST', body),
    onSuccess: (result) => { cache.invalidateQueries({ queryKey: ['admin-hospitals'] }); cache.invalidateQueries({ queryKey: ['admin-dashboard'] }); navigate(`/admin/hospitals/${result.id}`); }
  });
  function submit(event: FormEvent) {
    event.preventDefault();
    const problem = validateHospital(form, true);
    setValidation(problem);
    if (problem) return;
    create.mutate({
      name: form.name.trim(), code: form.code.trim(), phone: form.phone.trim(), email: form.email.trim(), city: form.city.trim(), address: form.address.trim(),
      plan: form.plan, subscriptionEnds: form.subscriptionEnds || null, active: form.active,
      adminName: form.adminName.trim(), adminEmail: form.adminEmail.trim(), adminPassword: form.adminPassword
    });
  }
  return (
    <>
      <PageHead title="Register hospital" back={{ to: '/admin/hospitals', label: 'Back to hospitals' }} />
      <form onSubmit={submit} noValidate>
        {(validation || create.isError) && <ErrorAlert error={create.isError ? create.error : new Error(validation!)} />}
        <HospitalFields form={form} setForm={setForm} creating />
        <div className="form-actions" style={{ marginTop: 4 }}>
          <button type="submit" className="btn btn-primary" disabled={create.isPending}><Icon name="check" size={18} /> {create.isPending ? 'Registering…' : 'Register hospital'}</button>
          <Link to="/admin/hospitals" className="btn btn-outline"><Icon name="x" size={18} /> Cancel</Link>
        </div>
      </form>
    </>
  );
}

export function EditHospitalPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const cache = useQueryClient();
  const hospital = useQuery({ queryKey: ['admin-hospital', id], queryFn: () => api<HospitalDetail>(`/admin/hospitals/${id}`) });
  const [form, setForm] = useState<HospitalFormState | null>(null);
  const [validation, setValidation] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) => mutate(`/admin/hospitals/${id}`, 'PATCH', body),
    onSuccess: () => { cache.invalidateQueries({ queryKey: ['admin-hospital', id] }); cache.invalidateQueries({ queryKey: ['admin-hospitals'] }); cache.invalidateQueries({ queryKey: ['admin-dashboard'] }); navigate(`/admin/hospitals/${id}`); }
  });
  if (hospital.isPending) return <Loading />;
  if (hospital.isError || !hospital.data) return <ErrorAlert error={hospital.error} />;
  const h = hospital.data;
  const current: HospitalFormState = form ?? {
    name: h.name, code: h.code, phone: h.phone, email: h.email ?? '', city: h.city, address: h.address ?? '',
    plan: h.plan, subscriptionEnds: h.subscriptionEnds ?? '', active: h.active, adminName: '', adminEmail: '', adminPassword: ''
  };
  function submit(event: FormEvent) {
    event.preventDefault();
    const problem = validateHospital(current, false);
    setValidation(problem);
    if (problem) return;
    save.mutate({
      name: current.name.trim(), code: current.code.trim(), phone: current.phone.trim(), email: current.email.trim(), city: current.city.trim(), address: current.address.trim(),
      plan: current.plan, subscriptionEnds: current.subscriptionEnds || null, active: current.active
    });
  }
  return (
    <>
      <PageHead title="Edit hospital" subtitle={h.name} back={{ to: `/admin/hospitals/${id}`, label: `Back to ${h.name}` }} />
      <form onSubmit={submit} noValidate>
        {(validation || save.isError) && <ErrorAlert error={save.isError ? save.error : new Error(validation!)} />}
        <HospitalFields form={current} setForm={setForm} creating={false} />
        <div className="form-actions" style={{ marginTop: 4 }}>
          <button type="submit" className="btn btn-primary" disabled={save.isPending}><Icon name="check" size={18} /> {save.isPending ? 'Saving…' : 'Save changes'}</button>
          <Link to={`/admin/hospitals/${id}`} className="btn btn-outline"><Icon name="x" size={18} /> Cancel</Link>
        </div>
      </form>
    </>
  );
}

// ------------------------------------------------------------------ hospital detail
function HospitalAdminRow({ hospitalId, admin }: { hospitalId: string; admin: HospitalDetail['administrators'][number] }) {
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const setPasswordMutation = useMutation({
    mutationFn: () => mutate(`/admin/hospitals/${hospitalId}/admins/${admin.id}/password`, 'POST', { password }),
    onSuccess: () => { setPassword(''); setMessage(`A new temporary password was set for ${admin.name}.`); setError(null); },
    onError: (e) => { setMessage(null); setError(e); }
  });
  function submit(event: FormEvent) {
    event.preventDefault();
    setMessage(null); setError(null);
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) { setError(new Error('At least 8 characters, with letters and numbers.')); return; }
    setPasswordMutation.mutate();
  }
  return (
    <tr>
      <td className="cell-strong">{admin.name}</td>
      <td>{admin.email}</td>
      <td className="nowrap">{admin.lastSignInAt ? fmtDateTime(admin.lastSignInAt) : 'Never'}</td>
      <td>
        <form className="row-gap" onSubmit={submit} style={{ flexWrap: 'nowrap' }}>
          <div style={{ width: 210, maxWidth: '100%' }}>
            <PasswordInput value={password} onChange={(v) => { setPassword(v); setMessage(null); setError(null); }} autoComplete="new-password" placeholder="New temporary password" />
          </div>
          <button type="submit" className="btn btn-outline btn-sm" style={{ height: 46 }} disabled={setPasswordMutation.isPending || !password}>
            <Icon name="key" size={16} /> Set
          </button>
        </form>
        {message && <div className="success-note">{message}</div>}
        {Boolean(error) && <div style={{ marginTop: 8 }}><ErrorAlert error={error} /></div>}
      </td>
    </tr>
  );
}

export function HospitalDetailPage() {
  const { id = '' } = useParams();
  const hospital = useQuery({ queryKey: ['admin-hospital', id], queryFn: () => api<HospitalDetail>(`/admin/hospitals/${id}`) });
  if (hospital.isPending) return <Loading />;
  if (hospital.isError || !hospital.data) return <ErrorAlert error={hospital.error} />;
  const h = hospital.data;
  return (
    <>
      <PageHead
        title={h.name}
        subtitle={`${h.code}, ${h.city}`}
        actions={<Link to={`/admin/hospitals/${id}/edit`} className="btn btn-primary"><Icon name="pencil" size={17} /> Edit hospital</Link>}
      />
      <div className="stat-grid">
        <Stat label="Active accounts" value={h.stats.accounts} icon="user" detail="Facility accounts" />
        <Stat label="Doctors" value={h.stats.doctors} icon="stethoscope" detail="Care team" />
        <Stat label="Patients registered" value={h.stats.patients} icon="users" detail="Facility records" />
        <Stat label="Visits this month" value={h.stats.visitsThisMonth} icon="activity" detail="Recorded this month" />
      </div>
      <Card title="Details" icon="hospital">
        <div className="card__body">
          <div className="form-grid form-grid--3" style={{ gap: '16px 28px' }}>
            <div><div className="muted">Access</div><Badge tone={h.active ? 'green' : 'amber'}>{h.status}</Badge></div>
            <div><div className="muted">Plan</div><div>{h.planLabel}</div></div>
            <div><div className="muted">Subscription ends</div><div>{fmtDate(h.subscriptionEnds, 'No end date')}</div></div>
            <div><div className="muted">Phone</div><div>{h.phone}</div></div>
            <div><div className="muted">Email</div><div>{h.email ?? 'Not recorded'}</div></div>
            <div><div className="muted">Address</div><div>{h.address ?? 'Not recorded'}</div></div>
          </div>
        </div>
      </Card>
      <Card title="Hospital administrators" icon="users">
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Name</th><th>Email</th><th>Last sign-in</th><th>Set a temporary password</th></tr></thead>
            <tbody>
              {h.administrators.length === 0 && <EmptyRow colSpan={4}>No hospital administrator accounts yet.</EmptyRow>}
              {h.administrators.map((admin) => <HospitalAdminRow key={admin.id} hospitalId={id} admin={admin} />)}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}

// ------------------------------------------------------------------ search accounts
export function SearchAccountsPage() {
  const [page, setPage] = useState(1);
  const accounts = useQuery({ queryKey: ['admin-search-accounts'], queryFn: () => api<SearchAccountRow[]>('/admin/search-accounts') });
  const visibleAccounts = pageSlice(accounts.data, page);
  return (
    <>
      <PageHead
        title="Search accounts"
        subtitle="They find a patient’s record by full name and mother’s name, and cannot change it."
        actions={<Link to="/admin/search-accounts/create" className="btn btn-primary"><Icon name="plus" size={18} /> Register search account</Link>}
      />
      {accounts.isError && <ErrorAlert error={accounts.error} />}
      <Card>
        <div className="table-wrap">
          <table className="table table--roomy">
            <thead><tr><th>Search account</th><th>Country</th><th>Access</th><th>People</th><th>Last sign-in</th></tr></thead>
            <tbody>
              {accounts.isPending && <EmptyRow colSpan={5}>Loading search accounts…</EmptyRow>}
              {accounts.data && accounts.data.length === 0 && <EmptyRow colSpan={5}>No search accounts yet.</EmptyRow>}
              {visibleAccounts.map((a) => (
                <tr key={a.id}>
                  <td><Link className="cell-main" to={`/admin/search-accounts/${a.id}`}>{a.name}</Link></td>
                  <td>{a.country}</td>
                  <td><Badge tone={a.active ? 'green' : 'amber'}>{a.active ? 'Active' : 'Suspended'}</Badge></td>
                  <td>{a.people}</td>
                  <td className="nowrap">{a.lastSignInAt ? fmtDateTime(a.lastSignInAt) : 'Never'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination page={page} total={accounts.data?.length ?? 0} onChange={setPage} />
      </Card>
    </>
  );
}

type AccountFormState = { name: string; country: string; phone: string; email: string; address: string; active: boolean; personName: string; personEmail: string; personPassword: string };

function AccountFields({ form, setForm }: { form: AccountFormState; setForm: (next: AccountFormState) => void }) {
  const set = (key: keyof AccountFormState) => (event: { target: { value: string } }) => setForm({ ...form, [key]: event.target.value });
  return (
    <Card title="Search account" icon="search">
      <div className="card__body">
        <div className="form-grid form-grid--2">
          <Field label="Name" required help="The person or organisation that will search, for example Embassy of Türkiye.">
            <input className="input" value={form.name} onChange={set('name')} autoComplete="off" />
          </Field>
          <Field label="Country" required><input className="input" value={form.country} onChange={set('country')} autoComplete="off" /></Field>
          <Field label="Phone" required><input className="input" value={form.phone} onChange={set('phone')} autoComplete="off" /></Field>
          <Field label="Email"><input className="input" type="email" value={form.email} onChange={set('email')} autoComplete="off" /></Field>
          <Field label="Address"><input className="input" value={form.address} onChange={set('address')} autoComplete="off" /></Field>
          <Field label="Access" required help="Suspending signs everyone with this search account out.">
            <select className="select" value={form.active ? 'active' : 'suspended'} onChange={(e) => setForm({ ...form, active: e.target.value === 'active' })}>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </select>
          </Field>
        </div>
      </div>
    </Card>
  );
}

function validateAccount(form: AccountFormState, creating: boolean): string | null {
  if (form.name.trim().length < 2) return 'Enter the search account name.';
  if (form.country.trim().length < 2) return 'Enter the country.';
  if (form.phone.trim().length < 3) return 'Enter the phone number.';
  if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) return 'Enter a valid email address.';
  if (creating) {
    if (form.personName.trim().length < 2) return 'Enter the first person’s name.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.personEmail.trim())) return 'Enter a valid email address for the first person.';
    if (form.personPassword.length < 8 || !/[A-Za-z]/.test(form.personPassword) || !/[0-9]/.test(form.personPassword)) return 'The temporary password needs at least 8 characters, with letters and numbers.';
  }
  return null;
}

export function CreateSearchAccountPage() {
  const navigate = useNavigate();
  const cache = useQueryClient();
  const [form, setForm] = useState<AccountFormState>({ name: '', country: '', phone: '', email: '', address: '', active: true, personName: '', personEmail: '', personPassword: '' });
  const [validation, setValidation] = useState<string | null>(null);
  const create = useMutation({
    mutationFn: (body: Record<string, unknown>) => mutate<{ id: string }>('/admin/search-accounts', 'POST', body),
    onSuccess: (result) => { cache.invalidateQueries({ queryKey: ['admin-search-accounts'] }); navigate(`/admin/search-accounts/${result.id}`); }
  });
  function submit(event: FormEvent) {
    event.preventDefault();
    const problem = validateAccount(form, true);
    setValidation(problem);
    if (problem) return;
    create.mutate({
      name: form.name.trim(), country: form.country.trim(), phone: form.phone.trim(), email: form.email.trim(), address: form.address.trim(), active: form.active,
      personName: form.personName.trim(), personEmail: form.personEmail.trim(), personPassword: form.personPassword
    });
  }
  return (
    <>
      <PageHead title="Register search account" back={{ to: '/admin/search-accounts', label: 'Back to search accounts' }} />
      <form onSubmit={submit} noValidate>
        {(validation || create.isError) && <ErrorAlert error={create.isError ? create.error : new Error(validation!)} />}
        <AccountFields form={form} setForm={setForm} />
        <Card title="First person" icon="user">
          <div className="card__body">
            <p className="card__intro">This person can find patients by full name and mother’s name. They choose their own password the first time they sign in. You can add more people afterwards.</p>
            <div className="form-grid form-grid--3">
              <Field label="Name" required><input className="input" value={form.personName} onChange={(e) => setForm({ ...form, personName: e.target.value })} autoComplete="off" /></Field>
              <Field label="Email" required><input className="input" type="email" value={form.personEmail} onChange={(e) => setForm({ ...form, personEmail: e.target.value })} autoComplete="off" /></Field>
              <Field label="Temporary password" required help="At least 8 characters, with letters and numbers.">
                <PasswordInput value={form.personPassword} onChange={(v) => setForm({ ...form, personPassword: v })} autoComplete="new-password" />
              </Field>
            </div>
          </div>
        </Card>
        <div className="form-actions" style={{ marginTop: 4 }}>
          <button type="submit" className="btn btn-primary" disabled={create.isPending}><Icon name="check" size={18} /> {create.isPending ? 'Registering…' : 'Register search account'}</button>
          <Link to="/admin/search-accounts" className="btn btn-outline"><Icon name="x" size={18} /> Cancel</Link>
        </div>
      </form>
    </>
  );
}

export function EditSearchAccountPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const cache = useQueryClient();
  const account = useQuery({ queryKey: ['admin-search-account', id], queryFn: () => api<SearchAccountDetail>(`/admin/search-accounts/${id}`) });
  const [form, setForm] = useState<AccountFormState | null>(null);
  const [validation, setValidation] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) => mutate(`/admin/search-accounts/${id}`, 'PATCH', body),
    onSuccess: () => { cache.invalidateQueries({ queryKey: ['admin-search-account', id] }); cache.invalidateQueries({ queryKey: ['admin-search-accounts'] }); navigate(`/admin/search-accounts/${id}`); }
  });
  if (account.isPending) return <Loading />;
  if (account.isError || !account.data) return <ErrorAlert error={account.error} />;
  const a = account.data;
  const current: AccountFormState = form ?? { name: a.name, country: a.country, phone: a.phone, email: a.email ?? '', address: a.address ?? '', active: a.active, personName: '', personEmail: '', personPassword: '' };
  function submit(event: FormEvent) {
    event.preventDefault();
    const problem = validateAccount(current, false);
    setValidation(problem);
    if (problem) return;
    save.mutate({ name: current.name.trim(), country: current.country.trim(), phone: current.phone.trim(), email: current.email.trim(), address: current.address.trim(), active: current.active });
  }
  return (
    <>
      <PageHead title="Edit search account" subtitle={a.name} back={{ to: `/admin/search-accounts/${id}`, label: `Back to ${a.name}` }} />
      <form onSubmit={submit} noValidate>
        {(validation || save.isError) && <ErrorAlert error={save.isError ? save.error : new Error(validation!)} />}
        <AccountFields form={current} setForm={setForm} />
        <div className="form-actions" style={{ marginTop: 4 }}>
          <button type="submit" className="btn btn-primary" disabled={save.isPending}><Icon name="check" size={18} /> {save.isPending ? 'Saving…' : 'Save changes'}</button>
          <Link to={`/admin/search-accounts/${id}`} className="btn btn-outline"><Icon name="x" size={18} /> Cancel</Link>
        </div>
      </form>
    </>
  );
}

function SearchPersonRow({ accountId, person }: { accountId: string; person: SearchAccountDetail['people'][number] }) {
  const cache = useQueryClient();
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const invalidate = () => cache.invalidateQueries({ queryKey: ['admin-search-account', accountId] });
  const setPasswordMutation = useMutation({
    mutationFn: () => mutate(`/admin/search-accounts/${accountId}/people/${person.id}/password`, 'POST', { password }),
    onSuccess: () => { setPassword(''); setMessage(`A new temporary password was set for ${person.name}.`); setError(null); },
    onError: (e) => { setMessage(null); setError(e); }
  });
  const toggleActive = useMutation({
    mutationFn: () => mutate(`/admin/search-accounts/${accountId}/people/${person.id}`, 'PATCH', { active: !person.active }),
    onSuccess: () => { setError(null); setMessage(null); invalidate(); },
    onError: (e) => setError(e)
  });
  function submit(event: FormEvent) {
    event.preventDefault();
    setMessage(null); setError(null);
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) { setError(new Error('At least 8 characters, with letters and numbers.')); return; }
    setPasswordMutation.mutate();
  }
  return (
    <tr>
      <td className="cell-strong">{person.name}{!person.active && <span className="cell-sub">Inactive</span>}</td>
      <td style={{ wordBreak: 'break-word', maxWidth: 190 }}>{person.email}</td>
      <td className="nowrap">{person.lastSignInAt ? fmtDateTime(person.lastSignInAt) : 'Never'}</td>
      <td>
        <form onSubmit={submit} style={{ maxWidth: 260 }}>
          <div className="row-gap" style={{ flexWrap: 'nowrap' }}>
            <PasswordInput value={password} onChange={(v) => { setPassword(v); setMessage(null); setError(null); }} autoComplete="new-password" placeholder="New temporary password" />
            <button type="submit" className="btn btn-outline btn-sm" style={{ height: 46 }} disabled={setPasswordMutation.isPending || !password}>
              <Icon name="key" size={16} /> Set
            </button>
          </div>
        </form>
        {message && <div className="success-note">{message}</div>}
        {Boolean(error) && <div style={{ marginTop: 8 }}><ErrorAlert error={error} /></div>}
      </td>
      <td className="td-actions">
        <button
          type="button" className={person.active ? 'btn btn-danger btn-sm' : 'btn btn-outline btn-sm'}
          disabled={toggleActive.isPending}
          onClick={() => toggleActive.mutate()}
        >
          <Icon name={person.active ? 'ban' : 'check'} size={16} /> {person.active ? 'Deactivate' : 'Activate'}
        </button>
      </td>
    </tr>
  );
}

function AddSearchPersonForm({ accountId }: { accountId: string }) {
  const cache = useQueryClient();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [validation, setValidation] = useState<string | null>(null);
  const add = useMutation({
    mutationFn: (body: { name: string; email: string; password: string }) => mutate(`/admin/search-accounts/${accountId}/people`, 'POST', body),
    onSuccess: () => { setName(''); setEmail(''); setPassword(''); setValidation(null); cache.invalidateQueries({ queryKey: ['admin-search-account', accountId] }); cache.invalidateQueries({ queryKey: ['admin-search-accounts'] }); }
  });
  function submit(event: FormEvent) {
    event.preventDefault();
    setValidation(null);
    if (name.trim().length < 2) { setValidation('Enter the person’s name.'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setValidation('Enter a valid email address.'); return; }
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) { setValidation('The temporary password needs at least 8 characters, with letters and numbers.'); return; }
    add.mutate({ name: name.trim(), email: email.trim(), password });
  }
  return (
    <Card title="Add another person" icon="user-plus">
      <form className="card__body" onSubmit={submit} noValidate>
        {(validation || add.isError) && <ErrorAlert error={add.isError ? add.error : new Error(validation!)} />}
        <div className="form-grid form-grid--3">
          <Field label="Name" required><input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" /></Field>
          <Field label="Email" required><input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" /></Field>
          <Field label="Temporary password" required help="At least 8 characters, with letters and numbers.">
            <PasswordInput value={password} onChange={setPassword} autoComplete="new-password" />
          </Field>
        </div>
        <div className="form-actions">
          <button type="submit" className="btn btn-outline" disabled={add.isPending}><Icon name="user-plus" size={18} /> {add.isPending ? 'Adding…' : 'Add person'}</button>
        </div>
      </form>
    </Card>
  );
}

export function SearchAccountDetailPage() {
  const { id = '' } = useParams();
  const [peoplePage, setPeoplePage] = useState(1);
  const account = useQuery({ queryKey: ['admin-search-account', id], queryFn: () => api<SearchAccountDetail>(`/admin/search-accounts/${id}`) });
  if (account.isPending) return <Loading />;
  if (account.isError || !account.data) return <ErrorAlert error={account.error} />;
  const a = account.data;
  return (
    <>
      <PageHead title={a.name} subtitle={a.country} actions={<Link to={`/admin/search-accounts/${id}/edit`} className="btn btn-primary"><Icon name="pencil" size={17} /> Edit search account</Link>} />
      <Card title="Details" icon="search">
        <div className="card__body">
          <div className="form-grid form-grid--4" style={{ gap: '16px 28px' }}>
            <div><div className="muted">Access</div><Badge tone={a.active ? 'green' : 'amber'}>{a.active ? 'Active' : 'Suspended'}</Badge></div>
            <div><div className="muted">Phone</div><div>{a.phone}</div></div>
            <div><div className="muted">Email</div><div>{a.email ?? 'Not recorded'}</div></div>
            <div><div className="muted">Address</div><div>{a.address ?? 'Not recorded'}</div></div>
          </div>
        </div>
      </Card>
      <Card title="People who can sign in" icon="users">
        <div className="table-wrap">
          <table className="table table--roomy">
            <thead><tr><th>Name</th><th>Email</th><th>Last sign-in</th><th>Set a temporary password</th><th aria-label="Actions" /></tr></thead>
            <tbody>
              {a.people.length === 0 && <EmptyRow colSpan={5}>No people can sign in to this search account yet.</EmptyRow>}
              {pageSlice(a.people, peoplePage).map((person) => <SearchPersonRow key={person.id} accountId={id} person={person} />)}
            </tbody>
          </table>
        </div>
        <Pagination page={peoplePage} total={a.people.length} onChange={setPeoplePage} />
      </Card>
      <AddSearchPersonForm accountId={id} />
    </>
  );
}

// ------------------------------------------------------------------ platform activity
export function PlatformActivityPage() {
  const activity = useQuery({ queryKey: ['admin-activity'], queryFn: () => api<ActivityRow[]>('/admin/activity') });
  return (
    <>
      <PageHead title="Activity log" subtitle="Who opened or changed what. Entries cannot be edited or deleted here." />
      <ActivityTable rows={activity.data} loading={activity.isPending} error={activity.error} />
    </>
  );
}
