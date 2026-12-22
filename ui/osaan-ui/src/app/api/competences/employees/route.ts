import { NextRequest, NextResponse } from 'next/server';
import { getEmployeeCompetences } from '@/api/generated/server/competences';
import { GetEmployeeCompetencesQueryParams } from '@/api/generated/zod/competences';
import { requireManagerAccess } from '@/lib/auth/manager-access';
import { handleRoute, validate } from '@/lib/route-handler';

export async function GET(request: NextRequest) {
  return handleRoute('reading employee competences', async () => {
    const accessToken = await requireManagerAccess(request.headers);
    const query = validate(GetEmployeeCompetencesQueryParams, { employeeIds: request.nextUrl.searchParams.getAll('employeeIds') });
    return NextResponse.json(await getEmployeeCompetences(query, { accessToken }));
  });
}
