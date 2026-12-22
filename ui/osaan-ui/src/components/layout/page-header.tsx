import { Container } from './container';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  /** The page's main action; an accent button stands out on the frame */
  action?: React.ReactNode;
}

function PageHeader({ title, subtitle, action }: PageHeaderProps) {
  return (
    <div className="on-frame bg-frame text-frame-text">
      <Container className="flex flex-wrap items-end justify-between gap-4 pt-5 pb-7">
        <div className="min-w-0">
          <h1 className="wrap-anywhere font-display text-3xl font-semibold text-frame-text md:text-4xl">{title}</h1>
          {subtitle && <p className="mt-1.5 max-w-2xl whitespace-pre-wrap wrap-anywhere text-sm font-sans">{subtitle}</p>}
        </div>
        {action && <div className="max-w-full shrink-0">{action}</div>}
      </Container>
    </div>
  );
}

export { PageHeader };
