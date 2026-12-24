import { lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './AuthContext.jsx';
import Layout from '../components/layout/Layout.jsx';
import { Spinner } from '../components/ui/ui.jsx';
import LoginPage from '../features/auth/LoginPage.jsx';
const DashboardPage = lazy(() => import('../features/dashboard/DashboardPage.jsx'));
const ReportsPage = lazy(() => import('../features/dashboard/ReportsPage.jsx'));
const LeadsPage = lazy(() => import('../features/leads/LeadsPage.jsx'));
const LeadDetailPage = lazy(() => import('../features/leads/LeadDetailPage.jsx'));
const PipelinePage = lazy(() => import('../features/pipeline/PipelinePage.jsx'));
const CustomersPage = lazy(() => import('../features/customers/CustomersPage.jsx'));
const CustomerDetailPage = lazy(() => import('../features/customers/CustomerDetailPage.jsx'));
const DealsPage = lazy(() => import('../features/deals/DealsPage.jsx'));
const TasksPage = lazy(() => import('../features/tasks/TasksPage.jsx'));
const TeamPage = lazy(() => import('../features/team/TeamPage.jsx'));
const SettingsPage = lazy(() => import('../features/settings/SettingsPage.jsx'));

function ProtectedRoute({ children, roles = null }) {
  const { user, isLoading } = useAuth();
  if (isLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-appbg">
        <div className="card"><Spinner label="Checking your session…" /></div>
      </main>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/dashboard" replace />;
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }
      >
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/leads" element={<LeadsPage />} />
        <Route path="/leads/:id" element={<LeadDetailPage />} />
        <Route path="/pipeline" element={<PipelinePage />} />
        <Route path="/customers" element={<CustomersPage />} />
        <Route path="/customers/:id" element={<CustomerDetailPage />} />
        <Route path="/deals" element={<DealsPage />} />
        <Route path="/tasks" element={<TasksPage />} />
        <Route
          path="/team"
          element={
            <ProtectedRoute roles={['ADMIN', 'MANAGER']}>
              <TeamPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/reports"
          element={
            <ProtectedRoute roles={['ADMIN', 'MANAGER']}>
              <ReportsPage />
            </ProtectedRoute>
          }
        />
        <Route path="/settings" element={<SettingsPage />} />
      </Route>
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
