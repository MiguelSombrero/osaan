import { Box, CssBaseline, ThemeProvider } from '@mui/material';
import { Navigate, Route, Routes } from 'react-router';
import LeftNav from './components/LeftNav';
import { RequireAdmin } from './components/RequireAdmin';
import TopBar from './components/TopBar';
import EmployeesPage from './pages/EmployeesPage';
import NotFoundPage from './pages/NotFoundPage';
import SkillsPage from './pages/SkillsPage';
import { theme } from './theme';
import { ErrorBoundary } from './components/ErrorBoundary';

export default function App() {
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
              <Routes>
                <Route path="/" element={<Navigate to="/skills" replace />} />
                <Route path="/skills" element={<SkillsPage />} />
                <Route path="/employees" element={<EmployeesPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </RequireAdmin>
          </Box>
        </Box>
      </ErrorBoundary>
    </ThemeProvider>
  );
}
