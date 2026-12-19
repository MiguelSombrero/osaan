import { Box, Button } from '@mui/material';
import { Component, ErrorInfo, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StatusPage } from './StatusPage';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
  /** The error is cleared when this changes: the page it came from is no longer the one shown */
  resetKey?: string;
  /** Outside the shell: the page is its own main landmark, and a reload is offered too */
  standalone?: boolean;
}

interface State {
  hasError: boolean;
}

/** What the user sees: the error itself is for the console, not for them. */
function ErrorFallback({ onRetry, standalone }: { onRetry: () => void; standalone: boolean }) {
  const { t } = useTranslation();

  const page = (
    <StatusPage
      icon="alert"
      title={t('errorBoundary.title')}
      actions={
        <>
          <Button variant="contained" size="large" onClick={onRetry}>
            {t('retry')}
          </Button>
          {standalone && (
            <Button variant="outlined" size="large" onClick={() => window.location.reload()}>
              {t('errorBoundary.reload')}
            </Button>
          )}
        </>
      }
    >
      {t('errorBoundary.text')}
    </StatusPage>
  );

  return standalone ? (
    <Box
      component="main"
      sx={{ minHeight: '100vh', display: 'grid', alignContent: 'center', p: 2 }}
    >
      {page}
    </Box>
  ) : (
    page
  );
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary caught:', error, errorInfo);
  }

  componentDidUpdate(previous: Props) {
    if (this.state.hasError && previous.resetKey !== this.props.resetKey) {
      this.handleReset();
    }
  }

  handleReset = () => {
    this.setState({ hasError: false });
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return <ErrorFallback onRetry={this.handleReset} standalone={!!this.props.standalone} />;
    }

    return this.props.children;
  }
}
