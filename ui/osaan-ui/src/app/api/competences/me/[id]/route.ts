import { NextRequest, NextResponse } from 'next/server';
import { fetchWithAuth } from '@/lib/server-api';
import { config } from '@/lib/config';
import { handleRoute, validate } from '@/lib/route-handler';
import { parsePathParams } from '@/lib/validation/path-params';
import {
  DeleteCompetenceParams,
  UpdateCompetenceRatingBody,
  UpdateCompetenceRatingParams,
} from '@/api/generated/zod/competences';

type Context = { params: Promise<{ id: string }> };

export async function DELETE(
  _request: NextRequest,
  context: Context
) {
  return handleRoute('deleting a competence', async () => {
    const { id } = parsePathParams(DeleteCompetenceParams, await context.params);
    await fetchWithAuth(config.competenceProfileApiUrl, `/v1/competences/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    return new NextResponse(null, { status: 204 });
  });
}

export async function PATCH(
  request: NextRequest,
  context: Context
) {
  return handleRoute('updating a competence rating', async () => {
    const { id } = parsePathParams(UpdateCompetenceRatingParams, await context.params);
    const body = validate(UpdateCompetenceRatingBody, await request.json().catch(() => null));
    const data = await fetchWithAuth(config.competenceProfileApiUrl, `/v1/competences/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
    return NextResponse.json(data);
  });
}
