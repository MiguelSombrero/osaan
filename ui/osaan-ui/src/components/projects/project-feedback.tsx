'use client';

import { createContext, useState, type ReactNode } from 'react';

export const ProjectNotice = createContext<(notice: string) => void>(() => {});

function oneRequest() {
  let requested = false;
  return {
    request: () => { requested = true; },
    take: () => {
      const was = requested;
      requested = false;
      return was;
    },
  };
}

/** Requested before going to the project list, which then focuses its heading, once */
export const ProjectListFocus = createContext(oneRequest());

export function ProjectFeedback({ children }: { children: ReactNode }) {
  const [notice, setNotice] = useState('');
  const [listFocus] = useState(oneRequest);
  return (
    <ProjectNotice value={setNotice}>
      <ProjectListFocus value={listFocus}>
        <p className="sr-only" role="status">{notice}</p>
        {children}
      </ProjectListFocus>
    </ProjectNotice>
  );
}
