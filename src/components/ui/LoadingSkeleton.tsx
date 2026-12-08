export function LoadingSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div
      role="status"
      aria-label="Loading content"
      className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-lg shadow-sm flex flex-col gap-gutter-md animate-pulse"
    >
      <div className="h-5 w-48 rounded bg-light-surface-container" />
      <div className="flex flex-col gap-gutter-sm">
        {Array.from({ length: rows }).map((_, idx) => (
          <div key={idx} className="h-12 w-full rounded bg-light-surface-container-low" />
        ))}
      </div>
    </div>
  );
}
