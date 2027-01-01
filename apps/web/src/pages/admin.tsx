import { FormEvent, useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ActivityRow, api, mutate, RoleDetail, RoleRow, StaffList, StaffRow } from '../api';
import { fmtDateTime } from '../format';
import { Icon } from '../icons';
import { PERMISSION_GROUPS, PERMISSIONS, TOTAL_PERMISSIONS } from '../permissions';
import { Badge, Card, EmptyRow, ErrorAlert, Field, Loading, PageHead, Pagination, PasswordInput, pageSlice } from '../ui';

// ------------------------------------------------------------------ staff list
export function StaffPage() {
  const staff = useQuery({ queryKey: ['staff'], queryFn: () => api<StaffList>('/hospital/staff') });
  const [page, setPage] = useState(1);
  const rows = pageSlice(staff.data?.rows, page);
  return (
    <>
      <PageHead
        title="Doctors and staff"
        subtitle={staff.data?.subtitle ?? 'Accounts at this hospital'}
        actions={<Link to="/staff/create" className="btn btn-primary"><Icon name="user-plus" size={18} /> Register person</Link>}
      />
      {staff.isError && <ErrorAlert error={staff.error} />}
      <Card>
        <div className="table-wrap">
          <table className="table table--roomy">
            <thead>
              <tr><th>Name</th><th>Role</th><th>Specialization or job</th><th>Phone</th><th>Last sign-in</th><th>Status</th><th aria-label="Actions" /></tr>
            </thead>
            <tbody>
              {staff.isPending && <EmptyRow colSpan={7}>Loading staff…</EmptyRow>}
              {rows.map((row) => (
                <tr key={row.id}>
                  <td><Link className="cell-main" to={`/staff/${row.id}/edit`}>{row.name}</Link><span className="cell-sub nowrap">{row.email}</span></td>
                  <td>{row.roleName}</td>
                  <td>{row.isDoctor ? (row.specialisation ?? '–') : (row.jobTitle ?? '–')}</td>
                  <td className="nowrap">{row.phone ?? '–'}</td>
                  <td className="nowrap">{row.lastSignInAt ? fmtDateTime(row.lastSignInAt) : 'Never'}</td>
                  <td><Badge tone={row.active ? 'green' : 'gray'}>{row.active ? 'Active' : 'Inactive'}</Badge></td>
                  <td className="td-actions">
                    <Link to={`/staff/${row.id}/edit`} className="btn-link"><Icon name="pencil" size={16} /> Edit</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination page={page} total={staff.data?.rows.length ?? 0} onChange={setPage} />
      </Card>
    </>
  );
}

type StaffFormState = {
  name: string; email: string; roleId: string; phone: string; specialisation: string; licenseNumber: string;
  jobTitle: string; password: string; active: boolean;
};
const emptyStaff: StaffFormState = { name: '', email: '', roleId: '', phone: '', specialisation: '', licenseNumber: '', jobTitle: '', password: '', active: true };

function StaffFields({ form, setForm, roles, editing }: { form: StaffFormState; setForm: (next: StaffFormState) => void; roles: RoleRow[] | undefined; editing: boolean }) {
  const set = (key: keyof StaffFormState) => (event: { target: { value: string } }) => setForm({ ...form, [key]: event.target.value });
  const role = roles?.find((r) => r.id === form.roleId);
  return (
    <>
      <div className="form-grid form-grid--2">
        <Field label="Full name" required><input className="input" value={form.name} onChange={set('name')} autoComplete="off" /></Field>
        <Field label="Email" required><input className="input" type="email" value={form.email} onChange={set('email')} autoComplete="off" /></Field>
        <Field label="Role" required help="The role decides what this person can see and do.">
          <select className="select" value={form.roleId} onChange={set('roleId')}>
            <option value="">Choose a role</option>
            {roles?.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </Field>
        <Field label="Phone"><input className="input" value={form.phone} onChange={set('phone')} autoComplete="off" /></Field>
        <Field label="Specialization" help={role?.isDoctor ? 'Required for doctors.' : undefined}><input className="input" value={form.specialisation} onChange={set('specialisation')} placeholder="For example General medicine" /></Field>
        <Field label="Medical license number" help={role?.isDoctor ? 'Required for doctors.' : undefined}><input className="input" value={form.licenseNumber} onChange={set('licenseNumber')} autoComplete="off" /></Field>
        <Field label="Job title" help="For example receptionist or lab technician."><input className="input" value={form.jobTitle} onChange={set('jobTitle')} /></Field>
        <Field
          label={editing ? 'New temporary password' : 'Temporary password'}
          required={!editing}
          help={editing ? 'Leave empty to keep the current password. At least 8 characters, with letters and numbers.' : 'At least 8 characters, with letters and numbers. They replace it when they first sign in.'}
        >
          <PasswordInput value={form.password} onChange={(v) => setForm({ ...form, password: v })} autoComplete="new-password" />
        </Field>
      </div>
      <label className="checkbox" style={{ marginTop: 18 }}>
        <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} /> Can sign in
      </label>
    </>
  );
}

export function CreateStaffPage() {
  const navigate = useNavigate();
  const cache = useQueryClient();
  const [form, setForm] = useState<StaffFormState>(emptyStaff);
  const [validation, setValidation] = useState<string | null>(null);
  const roles = useQuery({ queryKey: ['roles'], queryFn: () => api<RoleRow[]>('/hospital/roles') });
  const create = useMutation({
    mutationFn: (body: Record<string, unknown>) => mutate<{ id: string }>('/hospital/staff', 'POST', body),
    onSuccess: () => { cache.invalidateQueries({ queryKey: ['staff'] }); navigate('/staff'); }
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    setValidation(null);
    if (form.name.trim().length < 2) { setValidation('Enter the person’s full name.'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) { setValidation('Enter a valid email address.'); return; }
    if (!form.roleId) { setValidation('Choose a role.'); return; }
    const role = roles.data?.find((r) => r.id === form.roleId);
    if (role?.isDoctor && (!form.specialisation.trim() || !form.licenseNumber.trim())) { setValidation('Specialization and medical license number are required for doctors.'); return; }
    if (form.password.length < 8 || !/[A-Za-z]/.test(form.password) || !/[0-9]/.test(form.password)) { setValidation('The temporary password needs at least 8 characters, with letters and numbers.'); return; }
    create.mutate({
      name: form.name.trim(), email: form.email.trim(), roleId: form.roleId, phone: form.phone.trim(), specialisation: form.specialisation.trim(),
      licenseNumber: form.licenseNumber.trim(), jobTitle: form.jobTitle.trim(), password: form.password, active: form.active
    });
  }

  return (
    <>
      <PageHead title="Register doctor or staff" back={{ to: '/staff', label: 'Back to doctors and staff' }} />
      <form onSubmit={submit} noValidate>
        {(validation || create.isError) && <ErrorAlert error={create.isError ? create.error : new Error(validation!)} />}
        <Card>
          <div className="card__body">
            <StaffFields form={form} setForm={setForm} roles={roles.data} editing={false} />
          </div>
        </Card>
        <div className="form-actions" style={{ marginTop: 4 }}>
          <button type="submit" className="btn btn-primary" disabled={create.isPending}><Icon name="user-plus" size={18} /> {create.isPending ? 'Registering…' : 'Register person'}</button>
          <Link to="/staff" className="btn btn-outline"><Icon name="x" size={18} /> Cancel</Link>
        </div>
      </form>
    </>
  );
}

export function EditStaffPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const cache = useQueryClient();
  const staff = useQuery({ queryKey: ['staff'], queryFn: () => api<StaffList>('/hospital/staff') });
  const roles = useQuery({ queryKey: ['roles'], queryFn: () => api<RoleRow[]>('/hospital/roles') });
  const [form, setForm] = useState<StaffFormState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [validation, setValidation] = useState<string | null>(null);
  const row = staff.data?.rows.find((r: StaffRow) => r.id === id);

  useEffect(() => {
    if (!row || form) return;
    setForm({ name: row.name, email: row.email, roleId: row.roleId ?? '', phone: row.phone ?? '', specialisation: row.specialisation ?? '', licenseNumber: row.licenseNumber ?? '', jobTitle: row.jobTitle ?? '', password: '', active: row.active });
  }, [row, form]);

  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) => mutate(`/hospital/staff/${id}`, 'PATCH', body),
    onSuccess: () => { cache.invalidateQueries({ queryKey: ['staff'] }); navigate('/staff'); }
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!form) return;
    setValidation(null); setLoadError(null);
    if (form.name.trim().length < 2) { setValidation('Enter the person’s full name.'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) { setValidation('Enter a valid email address.'); return; }
    if (!form.roleId) { setValidation('Choose a role.'); return; }
    const role = roles.data?.find((r) => r.id === form.roleId);
    if (role?.isDoctor && (!form.specialisation.trim() || !form.licenseNumber.trim())) { setValidation('Specialization and medical license number are required for doctors.'); return; }
    if (form.password && (form.password.length < 8 || !/[A-Za-z]/.test(form.password) || !/[0-9]/.test(form.password))) { setValidation('The temporary password needs at least 8 characters, with letters and numbers.'); return; }
    const body: Record<string, unknown> = {
      name: form.name.trim(), email: form.email.trim(), roleId: form.roleId, phone: form.phone.trim(), specialisation: form.specialisation.trim(),
      licenseNumber: form.licenseNumber.trim(), jobTitle: form.jobTitle.trim(), active: form.active
    };
    if (form.password) body.password = form.password;
    save.mutate(body);
  }

  if (staff.isPending) return <Loading />;
  if (staff.isError) return <ErrorAlert error={staff.error} />;
  if (!row) return <div className="alert alert--warning"><Icon name="alert-triangle" size={19} /><span>That staff account was not found at this hospital.</span></div>;

  return (
    <>
      <PageHead title="Edit doctor or staff" subtitle={row.email} back={{ to: '/staff', label: 'Back to doctors and staff' }} />
      {form && (
        <form onSubmit={submit} noValidate>
          {(validation || loadError || save.isError) && <ErrorAlert error={save.isError ? save.error : new Error(validation || loadError || '')} />}
          <Card>
            <div className="card__body">
              <StaffFields form={form} setForm={setForm} roles={roles.data} editing />
            </div>
          </Card>
          <div className="form-actions" style={{ marginTop: 4 }}>
            <button type="submit" className="btn btn-primary" disabled={save.isPending}><Icon name="check" size={18} /> {save.isPending ? 'Saving…' : 'Save changes'}</button>
            <Link to="/staff" className="btn btn-outline"><Icon name="x" size={18} /> Cancel</Link>
          </div>
        </form>
      )}
    </>
  );
}

// ------------------------------------------------------------------ roles
export function RolesPage() {
  const roles = useQuery({ queryKey: ['roles'], queryFn: () => api<RoleRow[]>('/hospital/roles') });
  const [page, setPage] = useState(1);
  const visibleRoles = pageSlice(roles.data, page);
  return (
    <>
      <PageHead
        title="Roles and permissions"
        subtitle="Create roles for your hospital and choose what each one can do."
        actions={<Link to="/roles/create" className="btn btn-primary"><Icon name="plus" size={18} /> Register role</Link>}
      />
      {roles.isError && <ErrorAlert error={roles.error} />}
      <Card>
        <div className="table-wrap">
          <table className="table table--roomy">
            <thead><tr><th>Role</th><th>Permissions</th><th>People</th><th aria-label="Actions" /></tr></thead>
            <tbody>
              {roles.isPending && <EmptyRow colSpan={4}>Loading roles…</EmptyRow>}
              {visibleRoles.map((role) => (
                <tr key={role.id}>
                  <td>
                    <span className="row-gap" style={{ gap: 8 }}>
                      <Link className="cell-main" to={`/roles/${role.id}/edit`}>{role.name}</Link>
                      {role.isStandard && <Badge tone="gray">Standard</Badge>}
                    </span>
                    {role.description && <span className="cell-sub">{role.description}</span>}
                  </td>
                  <td>{role.permissionCount} of {TOTAL_PERMISSIONS}</td>
                  <td>{role.people}</td>
                  <td className="td-actions"><Link to={`/roles/${role.id}/edit`} className="btn-link"><Icon name="pencil" size={16} /> Edit</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination page={page} total={roles.data?.length ?? 0} onChange={setPage} />
      </Card>
    </>
  );
}

type RoleFormState = { name: string; description: string; isDoctor: boolean; permissions: string[] };

function RoleForm({ initial, editing, roleId, isStandard = false }: { initial: RoleFormState; editing: boolean; roleId?: string; isStandard?: boolean }) {
  const navigate = useNavigate();
  const cache = useQueryClient();
  const [form, setForm] = useState<RoleFormState>(initial);
  const [validation, setValidation] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) => editing ? mutate(`/hospital/roles/${roleId}`, 'PATCH', body) : mutate<{ id: string }>('/hospital/roles', 'POST', body),
    onSuccess: () => { cache.invalidateQueries({ queryKey: ['roles'] }); cache.invalidateQueries({ queryKey: ['role', roleId] }); navigate('/roles'); }
  });
  const remove = useMutation({
    mutationFn: () => mutate(`/hospital/roles/${roleId}/delete`, 'POST', {}),
    onSuccess: () => { cache.invalidateQueries({ queryKey: ['roles'] }); navigate('/roles'); }
  });

  function toggle(key: string, checked: boolean) {
    setForm((prev) => {
      const next = new Set(prev.permissions);
      if (checked) {
        next.add(key);
        const def = PERMISSIONS.find((p) => p.key === key);
        def?.requires.forEach((r) => next.add(r));
      } else {
        next.delete(key);
        // Remove anything that needs this permission.
        for (const def of PERMISSIONS) if (def.requires.includes(key)) next.delete(def.key);
      }
      return { ...prev, permissions: [...next] };
    });
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    setValidation(null);
    if (form.name.trim().length < 2) { setValidation('Enter a role name.'); return; }
    const body: Record<string, unknown> = { name: form.name.trim(), description: form.description.trim(), permissions: form.permissions };
    if (!editing) body.isDoctor = form.isDoctor;
    save.mutate(body);
  }

  const canDelete = editing && !isStandard;

  return (
    <form onSubmit={submit} noValidate>
      {(validation || save.isError || remove.isError) && <ErrorAlert error={save.isError ? save.error : remove.isError ? remove.error : new Error(validation!)} />}
      <Card title="Role" icon="shield-check">
        <div className="card__body">
          <div className="form-grid form-grid--2">
            <Field label="Role name" required help="For example receptionist, pharmacist or lab technician.">
              <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Field>
            <Field label="Description">
              <input className="input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </Field>
          </div>
          <label className="checkbox" style={{ marginTop: 16 }}>
            <input type="checkbox" checked={form.isDoctor} disabled={editing} onChange={(e) => setForm({ ...form, isDoctor: e.target.checked })} />
            <span>
              People with this role are doctors
              <span className="help" style={{ display: 'block', marginTop: 0 }}>They need a license number, and can be booked for appointments and assigned to visits.{editing ? ' This cannot be changed later.' : ''}</span>
            </span>
          </label>
        </div>
      </Card>

      {PERMISSION_GROUPS.map((group) => {
        const items = PERMISSIONS.filter((p) => p.group === group);
        const icon = group === 'Patients' ? 'users' : group === 'Visits and medical records' ? 'clipboard-plus' : group === 'Appointments' ? 'calendar' : 'shield';
        return (
          <Card key={group} title={group} icon={icon}>
            <div className="card__body">
              <div className="perm-group-grid">
                {items.map((perm) => {
                  const checked = form.permissions.includes(perm.key);
                  return (
                    <label className={`perm-card${checked ? ' perm-card--on' : ''}`} key={perm.key}>
                      <input type="checkbox" checked={checked} onChange={(e) => toggle(perm.key, e.target.checked)} />
                      <span>
                        <span className="perm-card__label" style={{ display: 'block' }}>{perm.label}</span>
                        <span className="perm-card__desc" style={{ display: 'block' }}>{perm.description}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          </Card>
        );
      })}

      <div className="form-actions" style={{ marginTop: 4 }}>
        <button type="submit" className="btn btn-primary" disabled={save.isPending}><Icon name="check" size={18} /> {save.isPending ? 'Saving…' : editing ? 'Save changes' : 'Register role'}</button>
        <Link to="/roles" className="btn btn-outline"><Icon name="x" size={18} /> Cancel</Link>
        {canDelete && (
          <button
            type="button"
            className="btn btn-danger" style={{ marginLeft: 'auto' }} disabled={remove.isPending}
            onClick={() => { if (window.confirm(`Delete the role “${initial.name}”? This cannot be undone.`)) remove.mutate(); }}
          >
            <Icon name="trash" size={17} /> Delete role
          </button>
        )}
      </div>
    </form>
  );
}

export function CreateRolePage() {
  return (
    <>
      <PageHead title="Register role" subtitle="Tick everything people with this role should be able to do." back={{ to: '/roles', label: 'Back to roles and permissions' }} />
      <RoleForm initial={{ name: '', description: '', isDoctor: false, permissions: [] }} editing={false} />
    </>
  );
}

export function EditRolePage() {
  const { id = '' } = useParams();
  const role = useQuery({ queryKey: ['role', id], queryFn: () => api<RoleDetail>(`/hospital/roles/${id}`) });
  if (role.isPending) return <Loading />;
  if (role.isError || !role.data) return <ErrorAlert error={role.error} />;
  const initial: RoleFormState = { name: role.data.name, description: role.data.description ?? '', isDoctor: role.data.isDoctor, permissions: role.data.permissions };
  return (
    <>
      <PageHead title="Edit role" subtitle={role.data.isStandard ? 'Standard role — its name cannot be changed.' : 'Change the name or tick what this role can do.'} back={{ to: '/roles', label: 'Back to roles and permissions' }} />
      <RoleForm key={role.data.id} initial={initial} editing roleId={id} isStandard={role.data.isStandard} />
    </>
  );
}

// ------------------------------------------------------------------ activity log
export function ActivityTable({ rows, loading, error, scopeLabel = 'Hospital or search account' }: { rows: ActivityRow[] | undefined; loading: boolean; error: unknown; scopeLabel?: string }) {
  const [page, setPage] = useState(1);
  const visibleRows = pageSlice(rows, page);
  useEffect(() => setPage((current) => Math.min(current, Math.max(1, Math.ceil((rows?.length ?? 0) / 10)))), [rows?.length]);
  if (error) return <ErrorAlert error={error} />;
  return (
    <Card>
      <div className="table-wrap">
        <table className="table table--roomy">
          <thead>
            <tr><th>When</th><th>Who</th><th>{scopeLabel}</th><th>Activity</th><th>Fields changed</th><th>IP address</th></tr>
          </thead>
          <tbody>
            {loading && <EmptyRow colSpan={6}>Loading activity…</EmptyRow>}
            {rows && rows.length === 0 && <EmptyRow colSpan={6}>No activity has been recorded yet.</EmptyRow>}
            {visibleRows.map((row) => (
              <tr key={row.id}>
                <td className="nowrap">{fmtDateTime(row.at)}</td>
                <td>{row.actorName}</td>
                <td>{row.organisation}</td>
                <td className="cell-wrap">{row.activity}</td>
                <td>{row.fieldsChanged ?? '–'}</td>
                <td className="nowrap">{row.ipAddress}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination page={page} total={rows?.length ?? 0} onChange={setPage} />
    </Card>
  );
}

export function HospitalActivityPage() {
  const activity = useQuery({ queryKey: ['activity'], queryFn: () => api<ActivityRow[]>('/hospital/activity') });
  return (
    <>
      <PageHead title="Activity log" subtitle="Who opened or changed what. Entries cannot be edited or deleted here." />
      <ActivityTable rows={activity.data} loading={activity.isPending} error={activity.error} />
    </>
  );
}
