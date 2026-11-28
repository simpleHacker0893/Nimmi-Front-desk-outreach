"use client";

import { ErrorPanel } from "@/components/states";

export default function DashboardError({ retry }: { error: Error; retry: () => void }) {
  return <ErrorPanel onRetry={retry} />;
}
