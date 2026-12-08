import { Box, CssBaseline, ThemeProvider } from '@mui/material';
import { lazy, Suspense, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, Route, Routes } from 'react-router';
import LeftNav from './components/LeftNav';
import { Loading } from './components/Loading';
import { RequireAdmin } from './components/RequireAdmin';
import TopBar from './components/TopBar';
import NotFoundPage from './pages/NotFoundPage';
import { themeFor } from './theme';
import { ErrorBoundary } from './components/ErrorBoundary';

// Each page's code is loaded when its route is first shown. NotFoundPage is not:
// RequireAdmin needs it for every route.
const EmployeesPage = lazy(() => import('./pages/EmployeesPage'));
const SkillsPage = lazy(() => import('./pages/SkillsPage'));

export default function App() {
  const { i18n } = useTranslation();
  const theme = useMemo(() => themeFor(i18n.language), [i18n.language]);

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <ErrorBoundary>
        <TopBar />
        <Box
          sx={{
            display: 'flex',
          }}
        >
          <LeftNav />
          <Box component="main" sx={{ flex: 1, p: 3 }}>
            {/* Every route is admin-only: anyone else sees the 404 page, whatever the path */}
            <RequireAdmin>
              <Suspense fallback={<Loading />}>
                <Routes>
                  <Route path="/" element={<Navigate to="/skills" replace />} />
                  <Route path="/skills" element={<SkillsPage />} />
                  <Route path="/employees" element={<EmployeesPage />} />
                  <Route path="*" element={<NotFoundPage />} />
                </Routes>
              </Suspense>
            </RequireAdmin>
          </Box>
        </Box>
      </ErrorBoundary>
    </ThemeProvider>
  );
}
