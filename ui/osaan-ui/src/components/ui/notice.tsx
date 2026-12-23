/** The box of a passing success notice. Put it in a `role="status"` region that is there before it */
export function Notice({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 px-4 py-3 bg-success-soft text-success border border-success rounded-card shadow-lifted text-sm font-medium font-sans">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <polyline points="20 6 9 17 4 12" />
      </svg>
      {children}
    </div>
  );
}
