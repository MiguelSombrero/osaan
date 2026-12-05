import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { ManagerAccessDeniedError, SignInRequiredError } from './errors';
import { requireManagerAccess } from './manager-access';

export async function requireManagerPage(path: '/manager' | '/subscriptions'): Promise<void> {
  try {
    await requireManagerAccess(await headers());
  } catch (error) {
    if (error instanceof ManagerAccessDeniedError) notFound();
    if (error instanceof SignInRequiredError) {
      redirect('/auth/signin?' + new URLSearchParams({ callbackUrl: path }));
    }
    throw error;
  }
}
