import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { fetchWithAuth } from '@/lib/server-api';
import { authFailureResponse } from '@/lib/auth/api-errors';
import { config } from '@/lib/config';
import { parsePathParams } from '@/lib/validation/path-params';
import {
  DeleteCompetenceParams,
  UpdateCompetenceRatingBody,
  UpdateCompetenceRatingParams,
} from '@/api/generated/zod/competences';

type Context = { params: Promise<{ employeeId: string; competenceId: string }> };

export async function DELETE(
  _request: NextRequest,
  context: Context
) {
  const { employeeId, competenceId } = await context.params;
  const validated = parsePathParams(DeleteCompetenceParams, { employeeId, id: competenceId });
  if ('response' in validated) return validated.response;
  try {
    await fetchWithAuth(
      config.competenceProfileApiUrl,
      `/v1/competences/${encodeURIComponent(validated.data.id)}`,
      { method: 'DELETE' }
    );
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    const authFailure = authFailureResponse(error);
    if (authFailure) return authFailure;
    console.error('Error deleting competence:', error);
    const message = error instanceof Error ? error.message : 'Internal server error';
    return NextResponse.json(
      { error: 'Failed to delete competence', details: message },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  context: Context
) {
  const { employeeId, competenceId } = await context.params;
  const validated = parsePathParams(UpdateCompetenceRatingParams, { employeeId, id: competenceId });
  if ('response' in validated) return validated.response;

  const rawBody = await request.json().catch(() => null);
  const parsed = UpdateCompetenceRatingBody.safeParse(rawBody);

  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: z.flattenError(parsed.error) },
      { status: 400 }
    );
  }

  try {
    const data = await fetchWithAuth(
      config.competenceProfileApiUrl,
      `/v1/competences/${encodeURIComponent(validated.data.id)}`,
      { method: 'PATCH', body: JSON.stringify(parsed.data) }
    );
    return NextResponse.json(data);
  } catch (error) {
    const authFailure = authFailureResponse(error);
    if (authFailure) return authFailure;
    console.error('Error updating competence rating:', error);
    const message = error instanceof Error ? error.message : 'Internal server error';
    return NextResponse.json(
      { error: 'Failed to update competence', details: message },
      { status: 500 }
    );
  }
}
