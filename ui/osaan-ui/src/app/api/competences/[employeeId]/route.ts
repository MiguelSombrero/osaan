import { NextRequest, NextResponse } from 'next/server';
import { fetchWithAuth } from '@/lib/server-api';
import { config } from '@/lib/config';
import { handleRoute, validate } from '@/lib/route-handler';
import { CreateCompetencesBody } from '@/api/generated/zod/competences';

export async function GET(
  _request: NextRequest,
  _context: { params: Promise<{ employeeId: string }> }
) {
  return handleRoute('fetching the competence profile', async () =>
    NextResponse.json(await fetchWithAuth(config.competenceProfileApiUrl, `/v1/competences`))
  );
}

export async function POST(
  request: NextRequest,
  _context: { params: Promise<{ employeeId: string }> }
) {
  return handleRoute('creating competences', async () => {
    const body = validate(CreateCompetencesBody, await request.json().catch(() => null));
    const data = await fetchWithAuth(config.competenceProfileApiUrl, `/v1/competences`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
    return NextResponse.json(data, { status: 201 });
  });
}
