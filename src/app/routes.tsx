import { Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from '@/app/ProtectedRoute';
import { AdminComplaintQueuePage } from '@/features/admin/AdminComplaintQueuePage';
import { AssetDetailsPage } from '@/features/assets/AssetDetailsPage';
import { AssetRegisterPage } from '@/features/assets/AssetRegisterPage';
import { QRPassportPage } from '@/features/assets/QRPassportPage';
import { LoginPage } from '@/features/auth/LoginPage';
import { ComplaintDetailsPage } from '@/features/complaints/ComplaintDetailsPage';
import { MyComplaintsPage } from '@/features/complaints/MyComplaintsPage';
import { ReportProblemPage } from '@/features/complaints/ReportProblemPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { NotificationsPage } from '@/features/notifications/NotificationsPage';
import { RecurringFaultsPage } from '@/features/recurrence/RecurringFaultsPage';
import { PhaseModulePlaceholder } from '@/features/shared/PhaseModulePlaceholder';
import { TechnicianTasksPage } from '@/features/technician/TechnicianTasksPage';

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route
        path="/dashboard"
        element={
          <ProtectedRoute pageTitle="Home">
            <DashboardPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/report"
        element={
          <ProtectedRoute allowedRoles={['Reporter', 'Admin']} pageTitle="Report a Problem">
            <ReportProblemPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/my-complaints"
        element={
          <ProtectedRoute allowedRoles={['Reporter', 'Admin']} pageTitle="My Complaints">
            <MyComplaintsPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/complaints/:id"
        element={
          <ProtectedRoute pageTitle="Complaint Details">
            <ComplaintDetailsPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/admin/complaints"
        element={
          <ProtectedRoute allowedRoles={['Admin']} pageTitle="Admin Complaint Queue">
            <AdminComplaintQueuePage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/technician/tasks"
        element={
          <ProtectedRoute allowedRoles={['Technician']} pageTitle="Assigned Tasks">
            <TechnicianTasksPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/assets"
        element={
          <ProtectedRoute allowedRoles={['Admin', 'Technician', 'Management']} pageTitle="Asset Register">
            <AssetRegisterPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/qr-passport"
        element={
          <ProtectedRoute allowedRoles={['Reporter', 'Admin', 'Technician']} pageTitle="QR Equipment Passport">
            <QRPassportPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/assets/:assetLookup"
        element={
          <ProtectedRoute pageTitle="Asset Details">
            <AssetDetailsPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/recurring-faults"
        element={
          <ProtectedRoute allowedRoles={['Admin', 'Technician', 'Management']} pageTitle="Recurring Faults">
            <RecurringFaultsPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/analytics"
        element={
          <ProtectedRoute allowedRoles={['Admin', 'Management']} pageTitle="Analytics & Reports">
            <PhaseModulePlaceholder
              title="Analytics & Operations Reports"
              description="Live-data downtime, resolution time, priority distribution, technician workload, and recorded cost charts will be implemented in Phase 4."
              phaseLabel="Scheduled for Phase 4"
              icon="bar_chart"
            />
          </ProtectedRoute>
        }
      />

      <Route
        path="/notifications"
        element={
          <ProtectedRoute allowedRoles={['Reporter', 'Admin', 'Technician']} pageTitle="Notifications">
            <NotificationsPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/settings"
        element={
          <ProtectedRoute pageTitle="Settings">
            <PhaseModulePlaceholder
              title="User & Organization Settings"
              description="Profile preferences, organization locations, technician skills, and recurring-fault detection window settings will be finalized in Phase 2–3."
              phaseLabel="Scheduled for Phase 2–3"
              icon="settings"
            />
          </ProtectedRoute>
        }
      />

      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
