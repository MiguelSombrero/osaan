import { NextRequest, NextResponse } from 'next/server';
import { requireManagerAccess } from '@/lib/auth/manager-access';
import { search as searchCompetences } from '@/api/generated/server/competences';
import { SearchEmployeesQueryParams } from '@/api/generated/zod/competences';
import { handleRoute, validate } from '@/lib/route-handler';

export async function GET(request: NextRequest) {
  return handleRoute('searching employees', async () => {
    const accessToken = await requireManagerAccess(request.headers);
    // One `condition` per skill: the object form of the query string would keep only the last
    const search = validate(SearchEmployeesQueryParams, { condition: request.nextUrl.searchParams.getAll('condition') });

    const results = await searchCompetences(search, { accessToken });
    return NextResponse.json(results);
  });
}
