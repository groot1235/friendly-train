export default function Loading() {
  return (
    <div role="status" className="animate-pulse space-y-4">
      <div className="h-[50px] border-b border-border" />
      <div className="h-56 rounded-xl bg-muted" />
      <span className="sr-only">Loading workspace</span>
    </div>
  );
}
