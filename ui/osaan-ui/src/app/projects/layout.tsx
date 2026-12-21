import type { ReactNode } from 'react';
import { AuthUnavailable } from '@/components/auth-unavailable';
import { ProjectFeedback } from '@/components/projects/project-feedback';
import { requireManagerPage } from '@/lib/auth/manager-page';

export default async function ProjectsLayout({ children }: { children: ReactNode }) {
  return (await requireManagerPage('/projects')) ? <ProjectFeedback>{children}</ProjectFeedback> : <AuthUnavailable />;
}
