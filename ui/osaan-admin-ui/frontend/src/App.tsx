import { CssBaseline, ThemeProvider } from '@mui/material';
import { lazy, Suspense, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, Route, Routes, useLocation } from 'react-router';
import { AppShell } from './components/AppShell';
import { Loading } from './components/Loading';
import { RequireAdmin } from './components/RequireAdmin';
import NotFoundPage from './pages/NotFoundPage';
import { themeFor } from './theme';
import { ErrorBoundary } from './components/ErrorBoundary';

// Each page's code is loaded when its route is first shown. NotFoundPage is not:
// RequireAdmin needs it for every route.
const SkillsPage = lazy(() => import('./pages/SkillsPage'));
const SuggestedSkillsPage = lazy(() => import('./pages/SuggestedSkillsPage'));

export default function App() {
  const { i18n } = useTranslation();
  const { pathname } = useLocation();
  const theme = useMemo(() => themeFor(i18n.language), [i18n.language]);

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {/* A failure of the shell itself, which has no top bar to keep */}
      <ErrorBoundary standalone>
        <AppShell>
          {/* Every route is admin-only: anyone else sees the 404 page, whatever the path */}
          {/* A page's error stays inside the shell, so that the top bar and sign-out stay */}
          <ErrorBoundary resetKey={pathname}>
            <RequireAdmin>
              <Suspense fallback={<Loading />}>
                <Routes>
                  <Route path="/" element={<Navigate to="/skills" replace />} />
                  <Route path="/skills" element={<SkillsPage />} />
                  <Route path="/suggested-skills" element={<SuggestedSkillsPage />} />
                  <Route path="*" element={<NotFoundPage />} />
                </Routes>
              </Suspense>
            </RequireAdmin>
          </ErrorBoundary>
        </AppShell>
      </ErrorBoundary>
    </ThemeProvider>
  );
}
