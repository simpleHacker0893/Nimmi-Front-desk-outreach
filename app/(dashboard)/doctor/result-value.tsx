import { TriangleAlert } from "lucide-react";
import { outsideRange } from "@/components/workflow";
import type { TestValue } from "@/lib/contract";

export function range(v: Extract<TestValue, { state: "shown" }>): string {
  if (v.referenceLow && v.referenceHigh) return `${v.referenceLow}–${v.referenceHigh}`;
  if (v.referenceHigh) return `up to ${v.referenceHigh}`;
  if (v.referenceLow) return `from ${v.referenceLow}`;
  return "";
}

export function Abnormal({ value }: { value: TestValue }) {
  if (value.state !== "shown" || !outsideRange(value.text, value.referenceLow, value.referenceHigh)) return null;
  return (
    <span className="inline-flex items-center gap-1.5 font-bold text-old">
      <TriangleAlert aria-hidden className="size-4" />
      Abnormal
    </span>
  );
}
