import type { ReactNode } from 'react';
import { requireManagerPage } from '@/lib/auth/manager-page';

export default async function SubscriptionsLayout({ children }: { children: ReactNode }) {
  await requireManagerPage('/subscriptions');
  return children;
}
