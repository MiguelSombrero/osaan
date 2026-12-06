import { NextRequest, NextResponse } from 'next/server';
import { handleRoute, validate } from '@/lib/route-handler';
import { deleteCompetence, updateCompetenceRating } from '@/api/generated/server/competences';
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
    await deleteCompetence(id);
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
    return NextResponse.json(await updateCompetenceRating(id, body));
  });
}
