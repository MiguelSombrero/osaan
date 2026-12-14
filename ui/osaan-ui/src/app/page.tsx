import { headers } from 'next/headers';
import { getSessionCookie } from 'better-auth/cookies';
import { Home } from '@/components/home/home';

export default async function Page() {
  // Only whether there is a cookie: the browser asks for the session itself
  return <Home hasSessionCookie={getSessionCookie(await headers()) !== null} />;
}
