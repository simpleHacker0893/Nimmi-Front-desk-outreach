import QRCode from "qrcode";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import { orForbidden } from "@/components/or-forbidden";
import { getMyDetails } from "@/lib/test-data";

async function MyDetailsContent() {
  const me = await orForbidden(getMyDetails());
  // The QR holds only the patient code: scanning it still goes through the staff member's own access checks.
  const qr = await QRCode.toString(me.patientCode, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#0b1a33", light: "#ffffff" } });
  return (
    <>
      <h1 className="mb-6 text-2xl font-bold">My details</h1>
      <div className="flex flex-wrap items-start gap-6">
        <dl className="grid max-w-md flex-1 gap-4 rounded-lg border border-line bg-raised p-5">
          <div>
            <dt className="text-sm text-muted">Name</dt>
            <dd className="text-lg font-bold">{me.name}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted">Phone</dt>
            <dd className="text-lg tabular-nums">{me.phone}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted">Patient code</dt>
            <dd className="font-mono text-lg">{me.patientCode}</dd>
          </div>
        </dl>
        <figure className="w-56 rounded-lg border border-line bg-raised p-4 text-center">
          <div role="img" aria-label={`QR code for patient code ${me.patientCode}`} className="rounded bg-white p-1" dangerouslySetInnerHTML={{ __html: qr }} />
          <figcaption className="mt-3 text-sm text-muted">Show this at reception, the lab or the cash office to be found quickly.</figcaption>
        </figure>
      </div>
      <p className="mt-4 text-muted">To change these, ask at reception.</p>
    </>
  );
}

// Each page streams its own read: the role layout's boundary doesn't cover navigations between pages.
export default function MyDetails() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <MyDetailsContent />
    </Suspense>
  );
}
