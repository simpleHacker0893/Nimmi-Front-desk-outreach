import type { PaymentMethod, SendBackReason, TestStep } from "@/lib/tests";

export function benchNext(step: TestStep): { to: TestStep; label: string } | null {
  switch (step) {
    case "paid":
    case "sent_back":
      return { to: "sample_collected", label: "Collect sample" };
    case "sample_collected":
      return { to: "in_analysis", label: "Start analysis" };
    case "in_analysis":
      return { to: "verified", label: "Enter result" };
    default:
      return null;
  }
}

export function outsideRange(value: string, low: string | null, high: string | null): boolean | null {
  const v = Number(value);
  if (value.trim() === "" || Number.isNaN(v) || (low == null && high == null)) return null;
  return (low != null && v < Number(low)) || (high != null && v > Number(high));
}

export function totalKes(rows: { priceKes?: number }[]): number {
  return rows.reduce((sum, r) => sum + (r.priceKes ?? 0), 0);
}

export const SEND_BACK_LABEL: Record<SendBackReason, string> = {
  haemolysed: "Haemolysed",
  clotted: "Clotted",
  insufficient_volume: "Insufficient volume",
  mislabelled: "Mislabelled or unlabelled",
  wrong_tube: "Wrong tube",
  other: "Other",
};

export const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  cash: "Cash",
  mpesa: "M-Pesa",
  insurance: "Insurance",
  sha: "SHA",
};
