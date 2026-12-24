import { Alert, Box } from '@mui/material';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import type { ApiError } from '@/api/errors';
import { ApiErrorAlert } from '@/components/ApiErrorAlert';

export type Notice =
  | { kind: 'success'; message: string }
  // A decision another admin made first: nothing failed, but the admin has to be told
  | { kind: 'warning'; message: string }
  | { kind: 'error'; error: ApiError; context: string };

interface NoticeApi {
  notice: Notice | null;
  show: (notice: Notice) => void;
  clear: () => void;
}

// Outside a provider nothing is shown: a component used alone stays usable
const NoticeContext = createContext<NoticeApi>({ notice: null, show: () => {}, clear: () => {} });

/** The outcome of the last create or delete, for the one place the page shows it. */
export function SkillNoticeProvider({ children }: { children: ReactNode }) {
  const [notice, setNotice] = useState<Notice | null>(null);
  const clear = useCallback(() => setNotice(null), []);
  const value = useMemo(() => ({ notice, show: setNotice, clear }), [notice, clear]);
  return <NoticeContext.Provider value={value}>{children}</NoticeContext.Provider>;
}

export const useSkillNotice = () => useContext(NoticeContext);

/**
 * Where a create's or a delete's outcome shows, under the field. The status area is always in
 * the page, so a screen reader announces what is put into it (WCAG 4.1.3); an error is an alert.
 */
export function SkillNotice() {
  const { notice } = useSkillNotice();
  return (
    <Box>
      <div role="status">
        {notice?.kind === 'success' && (
          <Alert severity="success" role="none" sx={{ mt: 2 }}>
            {notice.message}
          </Alert>
        )}
      </div>
      {notice?.kind === 'warning' && (
        <Alert severity="warning" sx={{ mt: 2 }}>
          {notice.message}
        </Alert>
      )}
      {notice?.kind === 'error' && (
        <Box sx={{ mt: 2, '& > .MuiAlert-root': { mb: 0 } }}>
          <ApiErrorAlert error={notice.error} context={notice.context} />
        </Box>
      )}
    </Box>
  );
}
