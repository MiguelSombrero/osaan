import { NextRequest, NextResponse } from 'next/server';
import { handleRoute, validate } from '@/lib/route-handler';
import { getSkills } from '@/api/generated/server/skills';
import { getSkillsRequestSchema } from '@/lib/validation/schemas/skill.schema';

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
