import { NextRequest, NextResponse } from 'next/server';
import { handleRoute, validate } from '@/lib/route-handler';
import { addSkill, getSkills } from '@/api/generated/server/skills';
import { addSkillRequestSchema, getSkillsRequestSchema } from '@/lib/validation/schemas/skill.schema';

export async function GET(request: NextRequest) {
  return handleRoute('fetching skills', async () => {
    const { searchParams } = request.nextUrl;
    const query = validate(getSkillsRequestSchema, {
      ...Object.fromEntries(searchParams),
      ...(searchParams.has('sort') && { sort: searchParams.getAll('sort') }),
    });

    return NextResponse.json(await getSkills(query));
  });
}

export async function POST(request: NextRequest) {
  return handleRoute('adding a skill', async () => {
    // The schema keeps only the name: a source or approval from the browser never reaches the service
    const body = validate(addSkillRequestSchema, await request.json().catch(() => null));
    return NextResponse.json(await addSkill(body), { status: 201 });
  });
}
