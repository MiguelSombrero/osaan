import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** The 401 and 503 both backends-for-frontends answer; the admin backend's tests read the same file */
export const AUTH_PROBLEMS = JSON.parse(
  readFileSync(join(__dirname, '../../../auth-problems.json'), 'utf8')
) as Record<'401' | '503', { type: string; title: string }>;
