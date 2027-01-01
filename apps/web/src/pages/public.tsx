import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { DemoAccount, fetchDemoAccounts, mutate, Principal } from '../api';
import { useMe, usePrincipal } from '../auth';
import { initials } from '../format';
import { Icon, LogoMark } from '../icons';
import { ErrorAlert, Field, PageHead, PasswordInput } from '../ui';

/** Illustration: one shared patient record connected to four hospitals. */
export function NetworkArt({ className = '' }: { className?: string }) {
  const node = (x: number, y: number) => (
    <g>
      <circle cx={x} cy={y} r="42" fill="rgba(143,216,203,0.035)" stroke="#3F8F88" strokeWidth="1.6" />
      <g transform={`translate(${x - 19} ${y - 19}) scale(1.58)`} fill="none" stroke="#C3E7E0" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 21V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v13" />
        <path d="M17 11h3a2 2 0 0 1 2 2v8" />
        <path d="M1 21h22" />
        <path d="M9 10h4M11 8v4" />
        <path d="M9 21v-4h4v4" />
      </g>
    </g>
  );
  return (
    <svg className={className} viewBox="0 0 760 560" width="100%" style={{ maxWidth: 720, height: 'auto' }} role="img" aria-label="One patient record shared by four hospitals">
      <g fill="none" stroke="#4A9A92" strokeWidth="1.8" strokeDasharray="2 8" strokeLinecap="round">
        <path d="M312 204 C 250 180, 220 158, 164 140" />
        <path d="M464 204 C 526 180, 556 158, 598 140" />
        <path d="M312 332 C 250 364, 220 396, 164 420" />
        <path d="M464 332 C 526 364, 556 396, 598 420" />
      </g>
      {node(120, 120)}
      {node(640, 120)}
      {node(120, 430)}
      {node(640, 430)}
      <rect x="310" y="150" width="156" height="230" rx="16" fill="#FFFFFF" />
      <circle cx="388" cy="204" r="25" fill="#DDF3EE" />
      <g stroke="#0B6B66" strokeWidth="5" strokeLinecap="round">
        <path d="M376 204h24M388 192v24" />
      </g>
      <g strokeLinecap="round">
        <path d="M334 250h108" stroke="#14302E" strokeWidth="5" />
        <path d="M324 274h128" stroke="#A9DDD3" strokeWidth="5" />
        <path d="M324 294h96" stroke="#A9DDD3" strokeWidth="5" />
        <path d="M316 344h30l14-22 18 42 14-26 10 6h64" stroke="#0B6763" strokeWidth="4.5" fill="none" strokeLinejoin="round" />
      </g>
    </svg>
  );
}

function Deco() {
  return (
    <>
      <svg className="deco deco--plus" width="360" height="360" viewBox="0 0 200 200" aria-hidden="true">
        <path d="M72 18h56v54h54v56h-54v54H72v-54H18V72h54Z" fill="#0A3A37" transform="rotate(14 100 100)" />
      </svg>
      <svg className="deco deco--capsule" width="520" height="240" viewBox="0 0 420 220" aria-hidden="true">
        <rect x="70" y="45" width="280" height="128" rx="64" fill="none" stroke="#0B3B38" strokeWidth="24" />
      </svg>
      <svg className="deco deco--ring" width="520" height="520" viewBox="0 0 300 300" aria-hidden="true">
        <g fill="none" stroke="#0B3B38" strokeWidth="32" strokeLinecap="round">
          <path d="M150 42v216" />
          <path d="M42 150h216" />
        </g>
      </svg>
    </>
  );
}

export function Landing() {
  const me = useMe();
  return (
    <div className="landing">
      <Deco />
      <div className="landing__logo"><LogoMark size={44} /> DaryeelLink</div>
      <div className="landing__body">
        <div>
          <h1 className="landing__title">One patient<br />record, shared by<br />every hospital.</h1>
          <p className="landing__text">Register patients, record visits, and see what other hospitals have already diagnosed, prescribed and tested.</p>
          <Link to={me.data ? '/dashboard' : '/login'} className="landing__cta"><Icon name="log-in" size={22} /> {me.data ? 'Open DaryeelLink' : 'Sign in'}</Link>
          <p className="landing__note">Hospitals are registered by the DaryeelLink administrator. Staff accounts are created by each hospital.</p>
        </div>
        <div className="landing__art"><NetworkArt /></div>
      </div>
    </div>
  );
}

export function Login() {
  const cache = useQueryClient();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);

  const demo = useQuery({ queryKey: ['demo-accounts'], queryFn: fetchDemoAccounts, retry: false, staleTime: 5 * 60 * 1000 });
  const login = useMutation({
    mutationFn: (creds: { email: string; password: string }) => mutate<Principal>('/auth/login', 'POST', creds),
    onSuccess: (user) => {
      cache.setQueryData(['me'], user);
      navigate('/dashboard', { replace: true });
    },
    onError: () => setPicked(null)
  });

  function changeEmail(value: string) { setEmail(value); setLocalError(null); login.reset(); }
  function changePassword(value: string) { setPassword(value); setLocalError(null); login.reset(); }

  function submit(event: FormEvent) {
    event.preventDefault();
    setLocalError(null);
    const trimmed = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) { setLocalError('Enter a valid email address.'); return; }
    if (!password) { setLocalError('Enter your password.'); return; }
    setPicked(null);
    login.mutate({ email: trimmed, password });
  }

  function pick(account: DemoAccount) {
    setLocalError(null);
    login.reset();
    setEmail(account.email);
    setPassword(account.password);
    setPicked(account.email);
    login.mutate({ email: account.email, password: account.password });
  }

  const pickedAccount = demo.data?.groups.flatMap((g) => g.accounts).find((a) => a.email === picked);
  const busy = login.isPending;

  return (
    <div className="login">
      <section className="login__left">
        <Deco />
        <Link to="/" className="login__logo" style={{ color: 'inherit', textDecoration: 'none' }}><LogoMark size={44} /> DaryeelLink</Link>
        <div className="login__art"><NetworkArt /></div>
        <div className="login__tagline">
          <h2>One patient record,<br />shared by every hospital.</h2>
          <p>See what other hospitals have already diagnosed, prescribed and tested.</p>
        </div>
      </section>
      <section className="login__right">
        <div className="login-card">
          <h1 className="login-title">Sign in</h1>
          <p className="login-sub">Use the email that was registered for you.</p>
          <form className="login-form" onSubmit={submit} noValidate>
            {localError && <ErrorAlert error={new Error(localError)} />}
            {login.isError && <ErrorAlert error={login.error} />}
            <Field label="Email" required>
              <div className="input-wrap">
                <Icon name="mail" size={18} className="input-leading" />
                <input className="input input--with-icon" type="email" name="email" autoComplete="username" value={email} onChange={(e) => changeEmail(e.target.value)} placeholder="name@hospital.test" />
              </div>
            </Field>
            <Field label="Password" required>
              <PasswordInput value={password} onChange={changePassword} autoComplete="current-password" name="password" placeholder="Your password" />
            </Field>
            <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
              <Icon name="log-in" size={19} /> {busy ? (pickedAccount ? `Signing in as ${pickedAccount.name}…` : 'Signing in…') : 'Sign in'}
            </button>
          </form>
          <div className="login-help">
            <Icon name="key" size={17} />
            <span>Forgot your password? Ask your administrator to set a new one.</span>
          </div>

          {demo.data?.enabled && demo.data.groups.length > 0 && (
            <div className="demo-panel">
              <div className="demo-panel__title"><Icon name="users" size={18} /> Demo accounts — one click signs you in</div>
              <div className="demo-panel__hint">Pick a person below. Their email and password fill in automatically and DaryeelLink signs you in.</div>
              {demo.data.groups.map((group) => (
                <div className="demo-group" key={group.label}>
                  <div className="demo-group__label">{group.label}<span className="demo-group__sub">{group.subtitle}</span></div>
                  <div className="demo-accounts">
                    {group.accounts.map((account) => (
                      <button
                        key={account.email}
                        type="button"
                        className={`demo-account${picked === account.email ? ' demo-account--picked' : ''}`}
                        onClick={() => pick(account)}
                        disabled={busy}
                        title={`Sign in as ${account.name} (${account.email})`}
                      >
                        <span className="avatar">{initials(account.name)}</span>
                        <span className="demo-account__text">
                          <span className="demo-account__name">{account.name}</span>
                          <span className="demo-account__role">{account.role}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              {pickedAccount && busy && (
                <div className="login-credentials-preview">
                  Signing in with <b>{pickedAccount.email}</b>
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

export function ChangePassword() {
  const me = usePrincipal();
  const cache = useQueryClient();
  const navigate = useNavigate();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [validation, setValidation] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const change = useMutation({
    mutationFn: (body: { currentPassword: string; newPassword: string; repeatPassword: string }) => mutate<{ ok: boolean }>('/auth/change-password', 'POST', body),
    onSuccess: () => {
      setDone(true);
      setCurrent(''); setNext(''); setRepeat('');
      cache.setQueryData<Principal>(['me'], (old) => (old ? { ...old, mustChangePassword: false } : old));
      cache.invalidateQueries({ queryKey: ['me'] });
      if (me.mustChangePassword) navigate('/dashboard', { replace: true });
    }
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    setValidation(null);
    setDone(false);
    if (!current) { setValidation('Enter your current password.'); return; }
    if (next.length < 8 || !/[A-Za-z]/.test(next) || !/[0-9]/.test(next)) { setValidation('Use at least 8 characters, with letters and numbers.'); return; }
    if (next !== repeat) { setValidation('The new passwords do not match.'); return; }
    if (next === current) { setValidation('Choose a password that is different from the current one.'); return; }
    change.mutate({ currentPassword: current, newPassword: next, repeatPassword: repeat });
  }

  return (
    <>
      <PageHead title="Change password" />
      {me.mustChangePassword && (
        <div className="alert alert--info" style={{ maxWidth: 560 }}>
          <Icon name="key" size={19} />
          <span>Your account was given a temporary password. Choose your own password to continue.</span>
        </div>
      )}
      <div className="card" style={{ maxWidth: 560 }}>
        <form className="card__body" onSubmit={submit} noValidate>
          {validation && <ErrorAlert error={new Error(validation)} />}
          {change.isError && <ErrorAlert error={change.error} />}
          {done && !change.isError && <div className="alert alert--success" role="status"><Icon name="check" size={19} /><span>Your password has been changed.</span></div>}
          <Field label="Current password" required>
            <PasswordInput value={current} onChange={setCurrent} autoComplete="current-password" />
          </Field>
          <div style={{ height: 18 }} />
          <Field label="New password" required help="At least 8 characters, with letters and numbers.">
            <PasswordInput value={next} onChange={setNext} autoComplete="new-password" />
          </Field>
          <div style={{ height: 18 }} />
          <Field label="Repeat new password" required>
            <PasswordInput value={repeat} onChange={setRepeat} autoComplete="new-password" />
          </Field>
          <div className="form-actions">
            <button type="submit" className="btn btn-primary" disabled={change.isPending}>
              <Icon name="key" size={18} /> {change.isPending ? 'Changing…' : 'Change password'}
            </button>
          </div>
        </form>
      </div>
    </>
  );
}
