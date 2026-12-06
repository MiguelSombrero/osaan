import type { ReactNode } from 'react';
import { requireManagerPage } from '@/lib/auth/manager-page';

export default async function ManagerLayout({ children }: { children: ReactNode }) {
  await requireManagerPage('/manager');
  return children;
}
