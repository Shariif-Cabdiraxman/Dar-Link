import { cloneElement, isValidElement, ReactElement, ReactNode, useEffect, useId, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertRow, errorMessage, mutate } from './api';
import { usePrincipal } from './auth';
import { genderLabel, initials } from './format';
import { Icon, IconName, LogoMark } from './icons';

// ------------------------------------------------------------------ layout
type NavItem = { to: string; label: string; icon: IconName; match: (path: string) => boolean };
type NavSection = { label: string; items: NavItem[] };

const starts = (prefix: string) => (path: string) => path === prefix || path.startsWith(`${prefix}/`);

function sectionsFor(me: ReturnType<typeof usePrincipal>): NavSection[] {
  if (me.isSystemAdmin) {
    return [{
      label: 'Platform',
      items: [
        { to: '/dashboard', label: 'Dashboard', icon: 'home', match: (p) => p === '/dashboard' || p === '/admin' },
        { to: '/admin/hospitals', label: 'Hospitals', icon: 'hospital', match: starts('/admin/hospitals') },
        { to: '/admin/search-accounts', label: 'Search accounts', icon: 'search', match: starts('/admin/search-accounts') },
        { to: '/admin/activity', label: 'Activity log', icon: 'activity', match: starts('/admin/activity') }
      ]
    }];
  }
  if (me.searchAccountId) {
    return [{ label: 'Patients', items: [{ to: '/find-patient', label: 'Find a patient', icon: 'search', match: starts('/find-patient') }] }];
  }
  const care: NavItem[] = [];
  if (me.permissions.includes('patients.find')) {
    care.push({ to: '/dashboard', label: 'Dashboard', icon: 'home', match: (p) => p === '/dashboard' });
    care.push({ to: '/patients', label: 'Patients', icon: 'users', match: (p) => starts('/patients')(p) || starts('/visits')(p) });
  }
  if (me.permissions.includes('appointments.see')) {
    care.push({ to: '/appointments', label: 'Appointments', icon: 'calendar', match: starts('/appointments') });
  }
  const admin: NavItem[] = [];
  if (me.permissions.includes('staff.manage')) admin.push({ to: '/staff', label: 'Doctors and staff', icon: 'stethoscope', match: starts('/staff') });
  if (me.permissions.includes('roles.manage')) admin.push({ to: '/roles', label: 'Roles and permissions', icon: 'shield-check', match: starts('/roles') });
  if (me.permissions.includes('activity.see')) admin.push({ to: '/activity', label: 'Activity log', icon: 'activity', match: starts('/activity') });
  const sections: NavSection[] = [{ label: 'Care', items: care }];
  if (admin.length) sections.push({ label: 'Administration', items: admin });
  return sections.filter((s) => s.items.length > 0);
}

function Sidebar({ collapsed, onNavigate }: { collapsed: boolean; onNavigate: () => void }) {
  const me = usePrincipal();
  const navigate = useNavigate();
  const cache = useQueryClient();
  const { pathname } = useLocation();
  const logout = useMutation({
    mutationFn: () => mutate<void>('/auth/logout', 'POST'),
    onSettled: () => {
      cache.clear();
      navigate('/login', { replace: true });
    }
  });
  const subtitle = me.isSystemAdmin ? 'Central administration' : me.hospitalName ?? me.searchAccountName ?? 'DaryeelLink';
  const roleLabel = me.isSystemAdmin ? 'System admin' : me.searchAccountId ? 'Search account' : me.roleName ?? '';
  return (
    <aside className="sidebar">
      <Link to="/dashboard" className="sidebar__brand" style={{ color: 'inherit', textDecoration: 'none' }} onClick={onNavigate} title="DaryeelLink">
        <LogoMark size={34} />
        <span className="brand-text">
          <span className="brand-name">DaryeelLink</span>
          <span className="brand-sub">{subtitle}</span>
        </span>
      </Link>
      <nav className="sidebar__nav" aria-label="Main menu">
        {sectionsFor(me).map((section) => (
          <div key={section.label}>
            <div className="nav-label">{section.label}</div>
            {section.items.map((item) => {
              const active = item.match(pathname);
              return (
                <Link key={item.to} to={item.to} className={`nav-item${active ? ' active' : ''}`} aria-current={active ? 'page' : undefined} title={collapsed ? item.label : undefined} onClick={onNavigate}>
                  <Icon name={item.icon} size={21} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
      <div className="side-card">
        <div className="side-user">
          <span className="avatar">{initials(me.name)}</span>
          <span className="side-user__details" style={{ minWidth: 0 }}>
            <div className="side-user__name">{me.name}</div>
            <div className="side-user__role">{roleLabel}</div>
          </span>
        </div>
        <div className="side-actions">
          <Link to="/password" className="side-action" onClick={onNavigate} title={collapsed ? 'Password' : undefined}><Icon name="key" size={16} /><span className="side-action__text">Password</span></Link>
          <button type="button" className="side-action" onClick={() => logout.mutate()} disabled={logout.isPending} title={collapsed ? 'Sign out' : undefined}>
            <Icon name="log-out" size={16} /><span className="side-action__text">Sign out</span>
          </button>
        </div>
      </div>
    </aside>
  );
}

export function Shell() {
  const location = useLocation();
  const me = usePrincipal();
  const [collapsed, setCollapsed] = useState(() => window.localStorage.getItem('dl-sidebar-collapsed') === 'true');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => window.localStorage.getItem('dl-theme') === 'light' ? 'light' : 'dark');

  useEffect(() => {
    window.localStorage.setItem('dl-sidebar-collapsed', String(collapsed));
  }, [collapsed]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem('dl-theme', theme);
  }, [theme]);

  useEffect(() => setMobileOpen(false), [location.pathname]);

  const title = routeTitle(location.pathname, me);
  const sections = sectionsFor(me);
  const section = sections.find((group) => group.items.some((item) => item.match(location.pathname)));
  const rootLabel = me.isSystemAdmin ? 'Platform' : me.searchAccountId ? (me.searchAccountName ?? 'Search account') : (me.hospitalName ?? 'DaryeelLink');

  return (
    <div className={`app${collapsed ? ' app--collapsed' : ''}${mobileOpen ? ' app--mobile-open' : ''}`}>
      <Sidebar collapsed={collapsed} onNavigate={() => setMobileOpen(false)} />
      {mobileOpen && <button className="sidebar-backdrop" type="button" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
      <main className="main">
        <div className="topbar">
          <div className="topbar__context">
            <button
              type="button"
              className="icon-button shell-toggle"
              aria-label={mobileOpen ? 'Close navigation' : collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={mobileOpen || !collapsed}
              onClick={() => {
                if (window.matchMedia('(max-width: 820px)').matches) setMobileOpen((open) => !open);
                else setCollapsed((value) => !value);
              }}
              title={mobileOpen ? 'Close navigation' : collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              <Icon name="panel-left" size={18} />
            </button>
            <div className="breadcrumb" aria-label="Breadcrumb">
              <span className="breadcrumb__root">{rootLabel}</span>
              <span className="breadcrumb__separator">/</span>
              {section && section.label !== rootLabel && <><span className="breadcrumb__section">{section.label}</span><span className="breadcrumb__separator">/</span></>}
              <span className="breadcrumb__current" aria-current="page">{title}</span>
            </div>
          </div>
          <button
            type="button"
            className="icon-button theme-toggle"
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            onClick={() => setTheme((value) => value === 'dark' ? 'light' : 'dark')}
          >
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} />
          </button>
        </div>
        <Outlet />
      </main>
    </div>
  );
}

function routeTitle(path: string, me: ReturnType<typeof usePrincipal>): string {
  if (path === '/' || path === '/dashboard' || path === '/hospital/dashboard' || path === '/admin') return 'Dashboard';
  if (path === '/login') return 'Sign in';
  if (path === '/password') return 'Change password';
  if (path === '/patients') return 'Patients';
  if (path === '/patients/create') return 'Register patient';
  if (/^\/patients\/[^/]+\/edit$/.test(path)) return 'Edit patient';
  if (/^\/patients\/[^/]+\/appointments\/create$/.test(path)) return 'Book appointment';
  if (/^\/patients\/[^/]+\/visits\/create$/.test(path)) return 'Start visit';
  if (/^\/patients\/[^/]+\/print$/.test(path) || /^\/find-patient\/[^/]+\/print$/.test(path)) return 'Print record';
  if (/^\/patients\/[^/]+$/.test(path) || /^\/find-patient\/[^/]+$/.test(path)) return me.searchAccountId ? 'Patient record' : 'Patient profile';
  if (/^\/visits\/[^/]+\/edit$/.test(path)) return 'Edit visit';
  if (/^\/visits\/[^/]+$/.test(path) || /^\/find-patient\/[^/]+\/visits\/[^/]+$/.test(path)) return 'Visit details';
  if (path === '/appointments') return 'Appointments';
  if (path === '/staff') return 'Doctors and staff';
  if (path === '/staff/create') return 'Register staff';
  if (/^\/staff\/[^/]+\/edit$/.test(path)) return 'Edit staff';
  if (path === '/roles') return 'Roles and permissions';
  if (path === '/roles/create') return 'Register role';
  if (/^\/roles\/[^/]+\/edit$/.test(path)) return 'Edit role';
  if (path === '/activity' || path === '/admin/activity') return 'Activity log';
  if (path === '/admin/hospitals') return 'Hospitals';
  if (path === '/admin/hospitals/create') return 'Register hospital';
  if (/^\/admin\/hospitals\/[^/]+\/edit$/.test(path)) return 'Edit hospital';
  if (/^\/admin\/hospitals\/[^/]+$/.test(path)) return 'Hospital details';
  if (path === '/admin/search-accounts') return 'Search accounts';
  if (path === '/admin/search-accounts/create') return 'Register search account';
  if (/^\/admin\/search-accounts\/[^/]+\/edit$/.test(path)) return 'Edit search account';
  if (/^\/admin\/search-accounts\/[^/]+$/.test(path)) return 'Search account details';
  if (path === '/find-patient') return 'Find a patient';
  return 'DaryeelLink';
}

// ------------------------------------------------------------------ small building blocks
export function PageHead({ title, subtitle, actions, back }: { title: string; subtitle?: ReactNode; actions?: ReactNode; back?: { to: string; label: string } }) {
  return (
    <header style={{ marginBottom: back ? 18 : 24 }}>
      {back && (
        <Link to={back.to} className="back-link" style={{ marginBottom: 12, fontSize: 16 }}>
          <Icon name="arrow-left" size={17} /> {back.label}
        </Link>
      )}
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div style={{ minWidth: 0 }}>
          <h1 className="page-title">{title}</h1>
          {subtitle && <div className="page-sub">{subtitle}</div>}
        </div>
        {actions && <div className="page-actions">{actions}</div>}
      </div>
    </header>
  );
}

export function Card({ title, icon, headRight, children, className = '', style }: { title?: ReactNode; icon?: IconName; headRight?: ReactNode; children: ReactNode; className?: string; style?: React.CSSProperties }) {
  return (
    <section className={`card ${className}`} style={style}>
      {title && (
        <div className="card__head">
          {icon && <Icon name={icon} size={20} />}
          <h2 className="card__title">{title}</h2>
          {headRight && <div className="card__head-right">{headRight}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export function Badge({ tone = 'gray', children }: { tone?: 'green' | 'amber' | 'red' | 'gray' | 'pink' | 'teal'; children: ReactNode }) {
  return <span className={`badge badge--${tone}`}>{children}</span>;
}

export function ErrorAlert({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <div className="alert alert--error" role="alert">
      <Icon name="alert-triangle" size={19} />
      <span>{errorMessage(error)}</span>
    </div>
  );
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="loading-block" role="status">
      <span className="spinner spinner--dark" /> {label}
    </div>
  );
}

export function EmptyRow({ colSpan, children }: { colSpan: number; children: ReactNode }) {
  return (
    <tr>
      <td colSpan={colSpan} className="table-empty">{children}</td>
    </tr>
  );
}

export function pageSlice<T>(items: readonly T[] | undefined, page: number, pageSize = 10): T[] {
  if (!items) return [];
  const start = (page - 1) * pageSize;
  return items.slice(start, start + pageSize);
}

export function Pagination({ page, pageSize = 10, total, onChange }: { page: number; pageSize?: number; total: number; onChange: (page: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) return null;
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);
  return (
    <div className="table-pagination">
      <span className="table-pagination__count">Showing {first}–{last} of {total}</span>
      <div className="table-pagination__controls">
        <button type="button" className="btn btn-outline btn-sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>Previous</button>
        <span className="table-pagination__page">Page {page} of {pages}</span>
        <button type="button" className="btn btn-outline btn-sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>Next</button>
      </div>
    </div>
  );
}

export function Field({
  label, required, help, error, className = '', children
}: { label?: ReactNode; required?: boolean; help?: ReactNode; error?: string; className?: string; children: ReactNode }) {
  const id = useId();
  let control = children;
  if (isValidElement(children)) {
    const el = children as ReactElement<{ id?: string }>;
    if (el.props.id === undefined) control = cloneElement(el, { id });
  }
  return (
    <div className={`field ${className}`}>
      {label && <label className="label" htmlFor={id}>{label}{required && <span className="req">*</span>}</label>}
      {control}
      {help && <div className="help">{help}</div>}
      {error && <div className="field-error" role="alert">{error}</div>}
    </div>
  );
}

export function PasswordInput({
  value, onChange, id, placeholder, autoComplete, name, disabled
}: { value: string; onChange: (value: string) => void; id?: string; placeholder?: string; autoComplete?: string; name?: string; disabled?: boolean }) {
  const [show, setShow] = useState(false);
  return (
    <div className="input-wrap">
      <input
        id={id} name={name} className="input" type={show ? 'text' : 'password'} value={value} placeholder={placeholder}
        autoComplete={autoComplete} disabled={disabled} onChange={(e) => onChange(e.target.value)}
      />
      <button type="button" className="btn-toggle" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'} title={show ? 'Hide password' : 'Show password'}>
        <Icon name={show ? 'eye-off' : 'eye'} size={20} />
      </button>
    </div>
  );
}

export function PatientBanner({ patient }: { patient: { fullName: string; patientNumber: string; age: number; gender: string; bloodGroup: string | null; alerts?: AlertRow[] } }) {
  const alerts = patient.alerts ?? [];
  const allergies = alerts.filter((a) => a.type === 'ALLERGY' && a.active);
  const conditions = alerts.filter((a) => a.type === 'CONDITION' && a.active);
  return (
    <section className="patient-banner" aria-label="Patient summary">
      <div className="pb-top">
        <span className="pb-name">{patient.fullName}</span>
        <span className="pb-meta">{patient.patientNumber}</span>
        <span className="pb-meta">{genderLabel(patient.gender)}, {patient.age} {patient.age === 1 ? 'year' : 'years'}</span>
        <span className="pb-meta">Blood group: {patient.bloodGroup ?? 'Not recorded'}</span>
      </div>
      <div className="pb-row">
        <div className="pb-pane pb-pane--allergy">
          <div className="pb-pane__title"><Icon name="alert-triangle" size={18} /> Allergies</div>
          <div className="pb-pane__text">{allergies.length ? allergies.map((a) => a.text).join('; ') : 'None recorded.'}</div>
        </div>
        <div className="pb-pane pb-pane--cond">
          <div className="pb-pane__title"><Icon name="heart" size={18} /> Long-term conditions</div>
          <div className="pb-pane__text">{conditions.length ? conditions.map((a) => a.text).join('; ') : 'None recorded.'}</div>
        </div>
      </div>
    </section>
  );
}

export function formatNameList(items: { name: string }[]): string {
  return items.map((i) => i.name).join(', ');
}
