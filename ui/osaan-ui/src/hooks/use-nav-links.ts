'use client';

import { usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAppSession } from '@/hooks/use-app-session';
import type { IconName } from '@/components/layout/icon';

export interface NavLink {
  href: string;
  label: string;
  icon: IconName;
  current: boolean;
}

async function readManagerAccess({ signal }: { signal: AbortSignal }): Promise<boolean> {
  const response = await fetch('/api/auth/manager', { signal });
  if (!response.ok) throw new Error('Manager check failed');
  const permissions = (await response.json()) as { isManager: boolean };
  return permissions.isManager === true;
}

/** Whether the signed-in user is a manager, and whether that is still unknown */
export function useManagerAccess(): { isManager: boolean; isPending: boolean } {
  const { isAuthenticated, userId } = useAppSession();
  const { data: isManager, isPending } = useQuery({
    queryKey: ['manager-access', userId],
    queryFn: readManagerAccess,
    enabled: isAuthenticated,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: true,
    retry: 2,
  });
  return { isManager: isManager === true, isPending };
}

/** Whether the signed-in user is a manager; false until that is known */
export function useIsManager(): boolean {
  return useManagerAccess().isManager;
}

/** The signed-in user's pages: `links` for a navigation bar, `pages` for one that lists home too */
export function useNavLinks(): { links: NavLink[]; pages: NavLink[] } {
  const { t } = useTranslation();
  const pathname = usePathname();
  const isManager = useIsManager();

  const link = (href: string, label: string, icon: IconName): NavLink => ({ href, label, icon, current: pathname === href });
  const links = [
    link('/competences', t('mySkills'), 'skills'),
    ...(isManager ? [
      link('/manager', t('findTalent'), 'find'),
      { ...link('/projects', t('projects.title'), 'projects'), current: pathname === '/projects' || pathname.startsWith('/projects/') },
    ] : []),
  ];

  return { links, pages: [link('/', t('home'), 'home'), ...links] };
}
