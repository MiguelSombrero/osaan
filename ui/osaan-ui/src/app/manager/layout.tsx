import type { ReactNode } from 'react';
import { AuthUnavailable } from '@/components/auth-unavailable';
import { requireManagerPage } from '@/lib/auth/manager-page';

export default async function ManagerLayout({ children }: { children: ReactNode }) {
  return (await requireManagerPage('/manager')) ? children : <AuthUnavailable />;
}
