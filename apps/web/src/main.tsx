import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ApiError } from './api';
import { HomeForKind, NeedsPermission, Protected, usePrincipal } from './auth';
import { Shell } from './ui';
import './style.css';
import { ChangePassword, Landing, Login } from './pages/public';
import { AppointmentsPage, BookAppointmentPage, HospitalDashboardPage } from './pages/dashboard';
import { EditPatientPage, PatientsPage, PatientRecordPage, PrintPage, RegisterPatientPage } from './pages/patients';
import { EditVisitPage, StartVisitPage, VisitDetailPage } from './pages/visits';
import { CreateRolePage, CreateStaffPage, EditRolePage, EditStaffPage, HospitalActivityPage, RolesPage, StaffPage } from './pages/admin';
import {
  CreateHospitalPage, CreateSearchAccountPage, EditHospitalPage, EditSearchAccountPage, HospitalDetailPage, HospitalsPage, PlatformActivityPage,
  PlatformDashboardPage, SearchAccountDetailPage, SearchAccountsPage
} from './pages/platform';
import { FindPatientPage, SearchVisitPage } from './pages/find';

function HomeSwitch() {
  const me = usePrincipal();
  if (me.searchAccountId) return <Navigate to="/find-patient" replace />;
  if (me.isSystemAdmin) return <Navigate to="/admin" replace />;
  if (!me.permissions.includes('patients.find')) return <Navigate to="/password" replace />;
  return <Navigate to="/hospital/dashboard" replace />;
}

function NotFound() {
  return (
    <div className="card" style={{ padding: 28 }}>
      <h1 className="page-title" style={{ fontSize: 30 }}>Page not found</h1>
      <p className="page-sub">The page you asked for does not exist. Choose a page from the menu.</p>
    </div>
  );
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failureCount, error) => {
        if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false;
        return failureCount < 1;
      },
      refetchOnWindowFocus: false
    }
  }
});

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />

        <Route element={<Protected />}>
          {/* Pages without the sidebar */}
          <Route path="/patients/:id/print" element={<PrintPage />} />
          <Route path="/find-patient/:id/print" element={<PrintPage readOnly />} />

          <Route element={<Shell />}>
            <Route path="/password" element={<ChangePassword />} />
            <Route path="/dashboard" element={<HomeSwitch />} />

            {/* Hospital */}
            <Route path="/hospital/dashboard" element={<HomeForKind kind="hospital"><NeedsPermission permission="patients.find"><HospitalDashboardPage /></NeedsPermission></HomeForKind>} />
            <Route path="/patients" element={<HomeForKind kind="hospital"><NeedsPermission permission="patients.find"><PatientsPage /></NeedsPermission></HomeForKind>} />
            <Route path="/patients/create" element={<HomeForKind kind="hospital"><NeedsPermission permission="patients.register"><RegisterPatientPage /></NeedsPermission></HomeForKind>} />
            <Route path="/patients/:id" element={<HomeForKind kind="hospital"><NeedsPermission permission="patients.find"><PatientRecordPage /></NeedsPermission></HomeForKind>} />
            <Route path="/patients/:id/edit" element={<HomeForKind kind="hospital"><NeedsPermission permission="patients.edit"><EditPatientPage /></NeedsPermission></HomeForKind>} />
            <Route path="/patients/:id/appointments/create" element={<HomeForKind kind="hospital"><NeedsPermission permission="appointments.book"><BookAppointmentPage /></NeedsPermission></HomeForKind>} />
            <Route path="/patients/:id/visits/create" element={<HomeForKind kind="hospital"><NeedsPermission permission="visits.start"><StartVisitPage /></NeedsPermission></HomeForKind>} />
            <Route path="/visits/:id" element={<HomeForKind kind="hospital"><NeedsPermission permission="patients.find"><VisitDetailPage /></NeedsPermission></HomeForKind>} />
            <Route path="/visits/:id/edit" element={<HomeForKind kind="hospital"><NeedsPermission permission="visits.read"><EditVisitPage /></NeedsPermission></HomeForKind>} />
            <Route path="/appointments" element={<HomeForKind kind="hospital"><NeedsPermission permission="appointments.see"><AppointmentsPage /></NeedsPermission></HomeForKind>} />
            <Route path="/staff" element={<HomeForKind kind="hospital"><NeedsPermission permission="staff.manage"><StaffPage /></NeedsPermission></HomeForKind>} />
            <Route path="/staff/create" element={<HomeForKind kind="hospital"><NeedsPermission permission="staff.manage"><CreateStaffPage /></NeedsPermission></HomeForKind>} />
            <Route path="/staff/:id/edit" element={<HomeForKind kind="hospital"><NeedsPermission permission="staff.manage"><EditStaffPage /></NeedsPermission></HomeForKind>} />
            <Route path="/roles" element={<HomeForKind kind="hospital"><NeedsPermission permission="roles.manage"><RolesPage /></NeedsPermission></HomeForKind>} />
            <Route path="/roles/create" element={<HomeForKind kind="hospital"><NeedsPermission permission="roles.manage"><CreateRolePage /></NeedsPermission></HomeForKind>} />
            <Route path="/roles/:id/edit" element={<HomeForKind kind="hospital"><NeedsPermission permission="roles.manage"><EditRolePage /></NeedsPermission></HomeForKind>} />
            <Route path="/activity" element={<HomeForKind kind="hospital"><NeedsPermission permission="activity.see"><HospitalActivityPage /></NeedsPermission></HomeForKind>} />

            {/* Platform (system administrator) */}
            <Route path="/admin" element={<HomeForKind kind="platform"><PlatformDashboardPage /></HomeForKind>} />
            <Route path="/admin/hospitals" element={<HomeForKind kind="platform"><HospitalsPage /></HomeForKind>} />
            <Route path="/admin/hospitals/create" element={<HomeForKind kind="platform"><CreateHospitalPage /></HomeForKind>} />
            <Route path="/admin/hospitals/:id" element={<HomeForKind kind="platform"><HospitalDetailPage /></HomeForKind>} />
            <Route path="/admin/hospitals/:id/edit" element={<HomeForKind kind="platform"><EditHospitalPage /></HomeForKind>} />
            <Route path="/admin/search-accounts" element={<HomeForKind kind="platform"><SearchAccountsPage /></HomeForKind>} />
            <Route path="/admin/search-accounts/create" element={<HomeForKind kind="platform"><CreateSearchAccountPage /></HomeForKind>} />
            <Route path="/admin/search-accounts/:id" element={<HomeForKind kind="platform"><SearchAccountDetailPage /></HomeForKind>} />
            <Route path="/admin/search-accounts/:id/edit" element={<HomeForKind kind="platform"><EditSearchAccountPage /></HomeForKind>} />
            <Route path="/admin/activity" element={<HomeForKind kind="platform"><PlatformActivityPage /></HomeForKind>} />

            {/* Search accounts */}
            <Route path="/find-patient" element={<HomeForKind kind="search"><FindPatientPage /></HomeForKind>} />
            <Route path="/find-patient/:id" element={<HomeForKind kind="search"><PatientRecordPage readOnly /></HomeForKind>} />
            <Route path="/find-patient/:patientId/visits/:visitId" element={<HomeForKind kind="search"><SearchVisitPage /></HomeForKind>} />

            <Route path="*" element={<NotFound />} />
          </Route>
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>
);
