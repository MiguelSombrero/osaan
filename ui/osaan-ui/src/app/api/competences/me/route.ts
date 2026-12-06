import { NextRequest, NextResponse } from 'next/server';
import { handleRoute, validate } from '@/lib/route-handler';
import { createCompetences, getProfile } from '@/api/generated/server/competences';
import { CreateCompetencesBody } from '@/api/generated/zod/competences';

// The profile of the signed-in user: competence-profile-service takes the user from the token.
export async function GET() {
  return handleRoute('fetching the competence profile', async () =>
    NextResponse.json(await getProfile())
  );
}

export async function POST(request: NextRequest) {
  return handleRoute('creating competences', async () => {
    const body = validate(CreateCompetencesBody, await request.json().catch(() => null));
    return NextResponse.json(await createCompetences(body), { status: 201 });
  });
}
