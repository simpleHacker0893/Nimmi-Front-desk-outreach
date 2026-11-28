import { Search } from "lucide-react";
import Link from "next/link";

// TODO(S2): read ?q=, call searchPatients(q), render PatientChoices or the patient panel,
// the Scan QR dialog, "/" to focus, and the old/missing mini count.
export function FindPatient({ basePath }: { basePath: "/reception" | "/nurse" }) {
  return (
    <>
      <h1 className="text-2xl font-bold">Where&apos;s my result?</h1>
      <form role="search" action={basePath} className="mt-6">
        <label htmlFor="q" className="font-bold">Find a patient</label>
        <div className="mt-2 flex gap-2">
          <div className="relative flex-1">
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted" />
            <input
              id="q"
              name="q"
              type="search"
              autoFocus
              autoComplete="off"
              aria-describedby="q-hint"
              placeholder="Name, phone, national ID, SHA number or patient code"
              className="min-h-12 w-full rounded-md border border-line-strong bg-raised pr-3 pl-10 text-lg text-ink placeholder:text-muted"
            />
          </div>
        </div>
        <p id="q-hint" className="mt-2 text-sm text-muted">Press / to search from anywhere.</p>
      </form>
      <p className="mt-10 text-muted">Search to see a patient&apos;s tests.</p>
      <p className="mt-2 text-muted">
        <Link href={`${basePath}/worklist`} className="font-bold text-ink underline">See the worklist</Link>
      </p>
    </>
  );
}
