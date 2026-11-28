export function PageSkeleton() {
  return (
    <div aria-busy="true" className="space-y-6">
      <span className="sr-only">Loading…</span>
      <div className="h-8 w-64 animate-pulse rounded bg-sunken" />
      <div className="space-y-px overflow-hidden rounded-lg border border-line">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-14 animate-pulse bg-sunken" />
        ))}
      </div>
    </div>
  );
}
