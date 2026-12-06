import { NextRequest, NextResponse } from 'next/server';
import { fetchWithAuth } from '@/lib/server-api';
import { config } from '@/lib/config';
import { handleRoute, validate } from '@/lib/route-handler';
import { getSkillsRequestSchema } from '@/lib/validation/schemas/skill.schema';

export async function GET(request: NextRequest) {
  return handleRoute('fetching skills', async () => {
    const { searchParams } = request.nextUrl;
    const query = validate(getSkillsRequestSchema, {
      ...Object.fromEntries(searchParams),
      ...(searchParams.has('sort') && { sort: searchParams.getAll('sort') }),
    });

    const queryParams = new URLSearchParams();
    if (query.query) queryParams.set('query', query.query);
    if (query.page !== undefined) queryParams.set('page', String(query.page));
    if (query.size !== undefined) queryParams.set('size', String(query.size));
    query.sort?.forEach((sort) => queryParams.append('sort', sort));

    const queryString = queryParams.toString();
    const endpoint = `/v1/skills${queryString ? `?${queryString}` : ''}`;

    return NextResponse.json(await fetchWithAuth(config.skillCatalogApiUrl, endpoint));
  });
}
