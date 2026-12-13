import { readRepoFile } from './repo-file';

/** The 401 and 503 both backends-for-frontends answer; the admin backend's tests read the same file */
export const AUTH_PROBLEMS = JSON.parse(
  readRepoFile('ui/auth-problems.json')
) as Record<'401' | '503', { type: string; title: string }>;
