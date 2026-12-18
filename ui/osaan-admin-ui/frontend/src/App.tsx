import { Box, CssBaseline, ThemeProvider } from '@mui/material';
import { lazy, Suspense, useMemo, useState } from 'react';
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
const SkillsPage = lazy(() => import('./pages/SkillsPage'));

export default function App() {
  const { i18n } = useTranslation();
  const theme = useMemo(() => themeFor(i18n.language), [i18n.language]);
  const [navOpen, setNavOpen] = useState(false);

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <ErrorBoundary>
        <TopBar onMenuClick={() => setNavOpen(true)} />
        <Box
          sx={{
            display: 'flex',
          }}
        >
          <LeftNav open={navOpen} onClose={() => setNavOpen(false)} />
          {/* minWidth: a table wider than the screen scrolls inside its container, not the page */}
          <Box component="main" sx={{ flex: 1, minWidth: 0, p: 3 }}>
            {/* Every route is admin-only: anyone else sees the 404 page, whatever the path */}
            <RequireAdmin>
              <Suspense fallback={<Loading />}>
                <Routes>
                  <Route path="/" element={<Navigate to="/skills" replace />} />
                  <Route path="/skills" element={<SkillsPage />} />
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
