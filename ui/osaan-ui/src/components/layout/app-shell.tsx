import { NavBar } from './nav-bar';
import { Container } from './container';
import { Footer } from './footer';

interface AppShellProps {
  children: React.ReactNode;
  containerClassName?: string;
}

function AppShell({ children, containerClassName }: AppShellProps) {
  return (
    <div className="min-h-screen bg-background flex flex-col">
      <NavBar />
      <main className="flex-1 py-8">
        <Container className={containerClassName}>{children}</Container>
      </main>
      <Footer />
    </div>
  );
}

export { AppShell };
