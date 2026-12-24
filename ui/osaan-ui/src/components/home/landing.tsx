'use client';

import { useTranslation } from 'react-i18next';
import { AppShell } from '@/components/layout/app-shell';
import { Container } from '@/components/layout/container';
import { Button } from '@/components/ui/button';
import { useAppSession } from '@/hooks/use-app-session';
import { SkillPlant, Tree } from './art';

const FEATURES = [
  { title: 'featureProfileTitle', text: 'featureProfileDesc', rating: 2 },
  { title: 'featureFindTitle', text: 'featureFindDesc', rating: 3 },
  { title: 'featureGrowTitle', text: 'featureGrowDesc', rating: 5 },
] as const;

/** What a visitor who is not signed in sees: what Osaan is, and how to sign in */
function Landing() {
  const { t } = useTranslation();
  const { isLoading, signIn } = useAppSession();

  return (
    <AppShell bleed>
      <Container className="grid min-h-[calc(100svh-4rem)] items-end gap-6 pt-10 md:grid-cols-[1.1fr_1fr]">
        <div className="min-w-0 self-center md:pb-24">
          <h1 className="wrap-anywhere font-display text-5xl font-semibold leading-[1.05] md:text-7xl" suppressHydrationWarning>
            {t('heroTitleLine1')}
            <br />
            {t('heroTitleLine2')}
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed md:text-xl" suppressHydrationWarning>
            {t('heroSubtitle')}
          </p>
          <Button
            variant="primary"
            size="lg"
            className="mt-8 h-auto min-h-12 max-w-full py-2"
            loading={isLoading}
            onClick={() => signIn()}
            suppressHydrationWarning
          >
            {t('signInButton')}
          </Button>
        </div>
        <Tree className="h-[42svh] w-full self-end md:h-[76svh]" />
      </Container>

      {FEATURES.map((feature) => (
        <section key={feature.title} className="border-t border-line py-20 md:py-32">
          <Container className="flex max-w-3xl items-center gap-6 md:gap-12">
            <SkillPlant rating={feature.rating} className="h-40 w-16 shrink-0 md:h-52 md:w-24" />
            <div className="min-w-0">
              <h2 className="break-words font-display text-3xl font-semibold md:text-5xl" suppressHydrationWarning>
                {t(feature.title)}
              </h2>
              <p className="mt-4 text-lg leading-relaxed" suppressHydrationWarning>
                {t(feature.text)}
              </p>
            </div>
          </Container>
        </section>
      ))}
    </AppShell>
  );
}

export { Landing };
