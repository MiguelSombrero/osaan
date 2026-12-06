import { NextRequest, NextResponse } from 'next/server';
import { requireManagerAccess } from '@/lib/auth/manager-access';
import { search as searchCompetences } from '@/api/generated/server/competences';
import { handleRoute, validate } from '@/lib/route-handler';
import { employeeSearchQuerySchema } from '@/lib/validation/schemas/manager.schema';

export async function GET(request: NextRequest) {
  return handleRoute('searching employees', async () => {
    const accessToken = await requireManagerAccess(request.headers);
    const search = validate(employeeSearchQuerySchema, Object.fromEntries(request.nextUrl.searchParams));

    const results = await searchCompetences({ skillName: search.skillName, rating: search.minRating }, { accessToken });
    return NextResponse.json(results);
  });
}
