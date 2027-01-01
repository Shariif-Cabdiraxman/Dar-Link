import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { currentUser, Principal } from './api';
import { Icon, LogoMark } from './icons';

export function useMe() {
  return useQuery({ queryKey: ['me'], queryFn: currentUser, retry: false, staleTime: 30_000 });
}

/** For components rendered inside Protected: the signed-in principal is always available. */
export function usePrincipal(): Principal {
  const me = useMe();
  return me.data as Principal;
}

export function Splash({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="auth-splash">
      <div className="auth-splash__box">
        <LogoMark size={56} />
        <div className="spinner" />
        <span>{label}</span>
      </div>
    </div>
  );
}

export function can(me: Principal, permission: string): boolean {
  return me.permissions.includes(permission);
}

export function Protected() {
  const me = useMe();
  const cache = useQueryClient();
  const location = useLocation();

  useEffect(() => {
    const onUnauthenticated = () => {
      cache.removeQueries({ queryKey: ['me'] });
    };
    window.addEventListener('dl:unauthenticated', onUnauthenticated);
    return () => window.removeEventListener('dl:unauthenticated', onUnauthenticated);
  }, [cache]);

  if (me.isPending) return <Splash label="Loading your account…" />;
  if (me.isError || !me.data) return <Navigate to="/login" replace />;
  if (me.data.mustChangePassword && location.pathname !== '/password') return <Navigate to="/password" replace />;
  return <Outlet />;
}

export function Forbidden() {
  return (
    <div className="card" style={{ padding: 28 }}>
      <div className="alert alert--warning mb-0">
        <Icon name="lock" size={20} />
        <span>You do not have permission to open this page. Choose another page from the menu.</span>
      </div>
    </div>
  );
}

/** Guards hospital pages by permission, showing a friendly message instead of an error. */
export function NeedsPermission({ permission, children }: { permission: string | string[]; children: React.ReactNode }) {
  const me = usePrincipal();
  const needed = Array.isArray(permission) ? permission : [permission];
  if (!needed.every((p) => me.permissions.includes(p))) return <Forbidden />;
  return <>{children}</>;
}

export function HomeForKind({ kind, children }: { kind: 'hospital' | 'platform' | 'search'; children: React.ReactNode }) {
  const me = usePrincipal();
  if (kind === 'platform' && !me.isSystemAdmin) return <Navigate to="/dashboard" replace />;
  if (kind === 'search' && !me.searchAccountId) return <Navigate to="/dashboard" replace />;
  if (kind === 'hospital' && (me.isSystemAdmin || me.searchAccountId)) return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}
