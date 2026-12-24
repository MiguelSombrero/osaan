import { NextRequest, NextResponse } from 'next/server';
import { handleRoute, validate } from '@/lib/route-handler';
import { getSkillByName } from '@/api/generated/server/skills';
import { skillByNameRequestSchema } from '@/lib/validation/schemas/skill.schema';

export async function GET(request: NextRequest) {
  return handleRoute('fetching a skill by name', async () => {
    const query = validate(skillByNameRequestSchema, Object.fromEntries(request.nextUrl.searchParams));
    return NextResponse.json(await getSkillByName(query));
  });
}
