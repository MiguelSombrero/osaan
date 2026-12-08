import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { AuthUnavailableError, ManagerAccessDeniedError, SignInRequiredError } from './errors';
import { requireManagerAccess } from './manager-access';

/**
 * Sends away a visitor who may not see a manager page. False means that cannot
 * be told right now: the layout shows `AuthUnavailable` instead of the page.
 */
export async function requireManagerPage(path: '/manager' | '/subscriptions'): Promise<boolean> {
  try {
    await requireManagerAccess(await headers());
    return true;
  } catch (error) {
    if (error instanceof ManagerAccessDeniedError) notFound();
    if (error instanceof SignInRequiredError) {
      redirect('/auth/signin?' + new URLSearchParams({ callbackUrl: path }));
    }
    if (error instanceof AuthUnavailableError) {
      console.error('[Auth] The session could not be checked or renewed:', error);
      return false;
    }
    throw error;
  }
}
