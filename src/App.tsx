import '@/lib/sentry';
import { lazy, Suspense } from 'react';
import { HashRouter, Routes, Route } from 'react-router-dom';
import { ActionsProvider } from '@/context/ActionsContext';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { ErrorBusProvider } from '@/components/ErrorBus';
import { Layout } from '@/components/Layout';
import DashboardOverview from '@/pages/DashboardOverview';
import { WorkflowPlaceholders } from '@/components/WorkflowPlaceholders';
import AdminPage from '@/pages/AdminPage';
import MitarbeiterverwaltungPage from '@/pages/MitarbeiterverwaltungPage';
import VertretungsregelungenPage from '@/pages/VertretungsregelungenPage';
import AbwesenheitsantraegePage from '@/pages/AbwesenheitsantraegePage';
import PublicFormMitarbeiterverwaltung from '@/pages/public/PublicForm_Mitarbeiterverwaltung';
import PublicFormVertretungsregelungen from '@/pages/public/PublicForm_Vertretungsregelungen';
import PublicFormAbwesenheitsantraege from '@/pages/public/PublicForm_Abwesenheitsantraege';
// <public:imports>
// </public:imports>
// <custom:imports>
// </custom:imports>

export default function App() {
  return (
    <ErrorBoundary>
      <ErrorBusProvider>
        <HashRouter>
          <ActionsProvider>
            <Routes>
              <Route path="public/6a901b7ef3bd9ea8afe3c8a0" element={<PublicFormMitarbeiterverwaltung />} />
              <Route path="public/6a901b8107a178f8877d6218" element={<PublicFormVertretungsregelungen />} />
              <Route path="public/6a901b82754d311db2c0682a" element={<PublicFormAbwesenheitsantraege />} />
              {/* <public:routes> */}
              {/* </public:routes> */}
              <Route element={<Layout />}>
                <Route index element={<><div className="mb-8"><WorkflowPlaceholders /></div><DashboardOverview /></>} />
                <Route path="mitarbeiterverwaltung" element={<MitarbeiterverwaltungPage />} />
                <Route path="vertretungsregelungen" element={<VertretungsregelungenPage />} />
                <Route path="abwesenheitsantraege" element={<AbwesenheitsantraegePage />} />
                <Route path="admin" element={<AdminPage />} />
                {/* <custom:routes> */}
                {/* </custom:routes> */}
              </Route>
            </Routes>
          </ActionsProvider>
        </HashRouter>
      </ErrorBusProvider>
    </ErrorBoundary>
  );
}
