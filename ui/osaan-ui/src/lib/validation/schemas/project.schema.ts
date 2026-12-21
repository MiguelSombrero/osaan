import { CreateProjectBody, createProjectResponseNameMax, createProjectResponseNameMin } from '@/api/generated/zod/projects';

export const projectNameMax = createProjectResponseNameMax;
export const projectDraftSchema = CreateProjectBody.extend({
  name: CreateProjectBody.shape.name.trim().min(createProjectResponseNameMin).max(projectNameMax),
});
