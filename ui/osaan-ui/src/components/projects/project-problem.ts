import { ApiError } from '@/api/fetcher';
import type { BffProblem } from '@/api/generated/projects/projects.schemas';

export function projectProblem(error: unknown) {
  if (error instanceof ApiError) return (error.data as BffProblem | undefined)?.type;
}
