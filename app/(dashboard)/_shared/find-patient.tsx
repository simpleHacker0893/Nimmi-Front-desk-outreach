import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import { PatientChoices } from "@/components/patient-choices";
import { noMatchText } from "@/components/result-lines";
import { getWorklist, searchPatients } from "@/lib/test-data";
import { orForbidden } from "@/components/or-forbidden";
import { SearchBox } from "../reception/_parts/search-box";
import { PatientPanel } from "../reception/_parts/patient-panel";

export type BasePath = "/reception" | "/nurse";

/** "Where's my result?" (03-ux §4): the search row stays on top; results or the patient panel open under it. */
export function FindPatient({ basePath, searchParams, patientId }: {
  basePath: BasePath;
  searchParams?: Promise<{ q?: string | string[] }>;
  patientId?: Promise<string>;
}) {
  return (
    <>
      <h1 className="text-2xl font-bold">Where&apos;s my result?</h1>
      <SearchBox basePath={basePath} />
      <div className="mt-8">
        <Suspense fallback={<PageSkeleton />}>
          {patientId ? <Panel patientId={patientId} basePath={basePath} /> : <Results basePath={basePath} searchParams={searchParams} />}
        </Suspense>
      </div>
    </>
  );
}

async function Panel({ patientId, basePath }: { patientId: Promise<string>; basePath: BasePath }) {
  return <PatientPanel patientId={await patientId} basePath={basePath} />;
}

async function Results({ basePath, searchParams }: { basePath: BasePath; searchParams?: Promise<{ q?: string | string[] }> }) {
  const raw = (await searchParams)?.q;
  const q = (Array.isArray(raw) ? raw[0] : raw)?.trim() ?? "";
  if (q.length < 2) return <Empty basePath={basePath} />;

  const result = await orForbidden(searchPatients(q));
  if (result.kind === "direct") redirect(`${basePath}/patients/${result.patientId}`);
  if (result.patients.length === 0) return <p role="status" className="text-muted">{noMatchText(q)}</p>;
  return (
    <PatientChoices
      hrefBase={`${basePath}/patients`}
      fields={["age", "phoneLast4", "nationalId", "sha", "code"]}
      patients={result.patients.map((p) => ({ ...p, age: p.age ?? undefined, sex: p.sex ?? undefined, phoneLast4: p.phoneLast4 ?? undefined }))}
    />
  );
}

async function Empty({ basePath }: { basePath: BasePath }) {
  const rows = await orForbidden(getWorklist());
  const missing = rows.filter((r) => r.status.flag === "missing").length;
  return (
    <>
      <p className="text-muted">Search to see a patient&apos;s tests.</p>
      <p className="mt-2 text-muted">
        {rows.length - missing} old · {missing} missing today →{" "}
        <Link href={`${basePath}/worklist`} className="font-bold text-ink underline">See the worklist</Link>
      </p>
    </>
  );
}
