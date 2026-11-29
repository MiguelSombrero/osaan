import { getServerSession } from 'next-auth';
import { getToken } from 'next-auth/jwt';
import { authOptions } from './auth';
import { isKeycloakEnabled, config } from './config';
import { cookies } from 'next/headers';
import type { NextRequest } from 'next/server';

export async function getSession() {
  if (!isKeycloakEnabled) {
    return null;
  }

  return await getServerSession(authOptions);
}

export async function getAccessToken(): Promise<string | null> {
  if (!isKeycloakEnabled) {
    return null;
  }

  // Keycloak's tokens can make the session cookie so large that NextAuth splits
  // it; getToken joins the chunks.
  const token = await getToken({
    req: { cookies: await cookies(), headers: {} } as unknown as NextRequest,
    secret: config.nextAuth.secret,
    decode: authOptions.jwt?.decode,
  });

  return (token?.accessToken as string) || null;
}
