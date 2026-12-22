import { NextRequest, NextResponse } from 'next/server';
import { searchByName } from '@/api/generated/server/employees';
import { FindEmployeesByNameQueryParams } from '@/api/generated/zod/employees';
import { requireManagerAccess } from '@/lib/auth/manager-access';
import { handleRoute, validate } from '@/lib/route-handler';

const nameQuery = FindEmployeesByNameQueryParams.extend({
  name: FindEmployeesByNameQueryParams.shape.name.trim().min(1),
});

export async function GET(request: NextRequest) {
  return handleRoute('searching employees by name', async () => {
    const accessToken = await requireManagerAccess(request.headers);
    const query = validate(nameQuery, { name: request.nextUrl.searchParams.get('name') ?? '' });
    return NextResponse.json(await searchByName(query, { accessToken }));
  });
}
