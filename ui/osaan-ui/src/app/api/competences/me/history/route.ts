import { NextResponse } from 'next/server';
import { getRatingHistory } from '@/api/generated/server/competences';
import { getEmployee } from '@/api/generated/server/employees';
import { SignInRequiredError } from '@/lib/auth/errors';
import { subjectFromAccessToken } from '@/lib/auth/roles';
import { getAccessToken } from '@/lib/auth/tokens';
import { isKeycloakEnabled } from '@/lib/config';
import { handleRoute } from '@/lib/route-handler';
import { UpstreamError } from '@/lib/upstream-errors';

// The signed-in user's own history. The employee is the token's `sub`, never the browser's.
export async function GET(request: Request) {
  return handleRoute('reading the own rating history', async () => {
    if (!isKeycloakEnabled) throw new SignInRequiredError();
    const accessToken = await getAccessToken(request.headers);
    const keycloakId = subjectFromAccessToken(accessToken);
    if (!keycloakId) throw new SignInRequiredError();

    // No record until the first competence is saved
    const employee = await getEmployee(keycloakId, { accessToken }).catch((error: unknown) => {
      if (error instanceof UpstreamError && error.status === 404) return null;
      throw error;
    });
    const history = employee?.id ? await getRatingHistory(employee.id, { accessToken }) : [];
    return NextResponse.json(history, { headers: { 'Cache-Control': 'no-store' } });
  });
}
