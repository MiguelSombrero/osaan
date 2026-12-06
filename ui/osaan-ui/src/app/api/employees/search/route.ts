import { NextRequest, NextResponse } from 'next/server';
import { fetchWithAuth } from '@/lib/server-api';
import { requireManagerAccess } from '@/lib/auth/manager-access';
import { config } from '@/lib/config';
import { handleRoute, validate } from '@/lib/route-handler';
import { employeeSearchQuerySchema } from '@/lib/validation/schemas/manager.schema';

export async function GET(request: NextRequest) {
  return handleRoute('searching employees', async () => {
    const accessToken = await requireManagerAccess(request.headers);
    const search = validate(employeeSearchQuerySchema, Object.fromEntries(request.nextUrl.searchParams));

    const queryParams = new URLSearchParams({
      skillName: search.skillName,
      rating: String(search.minRating),
    });
    const endpoint = `/v1/competences/search?${queryParams.toString()}`;

    return NextResponse.json(await fetchWithAuth(config.competenceProfileApiUrl, endpoint, { accessToken }));
  });
}
