'use client';

import { createContext, useState, type ReactNode } from 'react';

export const ProjectNotice = createContext<(notice: string) => void>(() => {});

export function ProjectFeedback({ children }: { children: ReactNode }) {
  const [notice, setNotice] = useState('');
  return (
    <ProjectNotice value={setNotice}>
      <p className="sr-only" role="status">{notice}</p>
      {children}
    </ProjectNotice>
  );
}
