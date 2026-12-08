import type { ReactNode } from 'react';
import { AuthUnavailable } from '@/components/auth-unavailable';
import { requireManagerPage } from '@/lib/auth/manager-page';

export default async function SubscriptionsLayout({ children }: { children: ReactNode }) {
  return (await requireManagerPage('/subscriptions')) ? children : <AuthUnavailable />;
}
