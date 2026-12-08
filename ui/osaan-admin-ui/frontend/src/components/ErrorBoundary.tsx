import { Alert, AlertTitle, Box, Button, Container } from '@mui/material';
import { Component, ErrorInfo, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
}

/** What the user sees: the error itself is for the console, not for them. */
function ErrorFallback({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();

  return (
    <Container maxWidth="sm" sx={{ py: 4 }}>
      <Alert severity="error">
        <AlertTitle>{t('errorBoundary.title')}</AlertTitle>
        {t('errorBoundary.text')}
        <Box sx={{ mt: 2 }}>
          <Button variant="outlined" size="small" onClick={onRetry}>
            {t('retry')}
          </Button>
        </Box>
      </Alert>
    </Container>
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

  handleReset = () => {
    this.setState({ hasError: false });
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return <ErrorFallback onRetry={this.handleReset} />;
    }

    return this.props.children;
  }
}
