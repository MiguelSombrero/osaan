import { NextResponse } from 'next/server';
import { getEmployee } from '@/api/generated/server/employees';
import { SignInRequiredError } from '@/lib/auth/errors';
import { appRolesFromAccessToken, subjectFromAccessToken } from '@/lib/auth/roles';
import { getAccessToken } from '@/lib/auth/tokens';
import { isKeycloakEnabled } from '@/lib/config';
import { handleRoute } from '@/lib/route-handler';
import { UpstreamError } from '@/lib/upstream-errors';

// The signed-in user's own record and roles. The id is the token's `sub`, never the browser's, and
// employee-service refreshes the record from that same token when it is the caller's own.
export async function GET(request: Request) {
  return handleRoute('fetching the own employee record', async () => {
    if (!isKeycloakEnabled) throw new SignInRequiredError();
    const accessToken = await getAccessToken(request.headers);
    const keycloakId = subjectFromAccessToken(accessToken);
    if (!keycloakId) throw new SignInRequiredError();

    // No record until the first competence is saved
    const employee = await getEmployee(keycloakId, { accessToken }).catch((error: unknown) => {
      if (error instanceof UpstreamError && error.status === 404) return null;
      throw error;
    });
    return NextResponse.json(
      { employee, roles: appRolesFromAccessToken(accessToken) },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  });
}
