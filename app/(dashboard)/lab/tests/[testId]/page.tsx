import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { compactDuration, formatTime } from "@/components/format";
import { orForbidden } from "@/components/or-forbidden";
import { PageSkeleton } from "@/components/page-skeleton";
import { ROLE_LABEL } from "@/components/role-label";
import { StatusBadge, STEP_META, UrgencyPill } from "@/components/status-badge";
import { urgencyOf } from "@/components/urgency";
import { SEND_BACK_LABEL } from "@/components/workflow";
import type { Role } from "@/lib/policy";
import { getLabTest } from "@/lib/test-data";
import { LabActions } from "../../lab-actions";
import { AmendResult } from "./amend-result";

async function TestDetail({ params }: { params: Promise<{ testId: string }> }) {
  const found = await orForbidden(getLabTest((await params).testId));
  if (!found) notFound();
  const { row: t, events } = found;
  const v = t.value.state === "shown" ? t.value : null;
  const range = v?.referenceLow && v.referenceHigh ? `${v.referenceLow}–${v.referenceHigh}` : null;
  const p = t.patient;

  return (
    <article className="space-y-6">
      <Link href="/lab" className="inline-flex min-h-11 items-center gap-2 font-bold text-accent hover:underline">
        <ArrowLeft aria-hidden className="size-4" /> Bench queue
      </Link>
      <header className="flex flex-wrap items-start gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold">{t.testName}</h1>
          <p className="mt-1 text-muted">
            {p.name} · <span className="font-mono">{p.patientCode}</span>
            {p.age != null && ` · ${p.age} y`}
            {p.sex && ` · ${p.sex[0].toUpperCase()}`} · requested by {t.requestedBy}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <UrgencyPill urgency={urgencyOf(t.status)} minutesLate={t.status.minutesLate} />
          <StatusBadge step={t.status.step} plain />
        </div>
      </header>

      <section aria-labelledby="result-h" className="rounded-lg border border-line bg-raised p-5">
        <h2 id="result-h" className="font-bold">Result</h2>
        {v ? (
          <dl className="mt-3 grid gap-4 sm:grid-cols-3">
            <div>
              <dt className="text-sm text-muted">Value</dt>
              <dd className="text-2xl font-bold tabular-nums">
                {v.text} {v.unit && <span className="text-base font-normal text-muted">{v.unit}</span>}
              </dd>
            </div>
            <div>
              <dt className="text-sm text-muted">Reference range</dt>
              <dd className="text-lg">{range ?? "Not set"}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted">In this step</dt>
              <dd className="text-lg tabular-nums">{compactDuration(t.status.minutesInStep)}</dd>
            </div>
          </dl>
        ) : (
          <p className="mt-2 text-muted">No value recorded yet. {t.status.line}</p>
        )}
        {t.sentBackReason && <p className="mt-3 font-bold text-sentback">Sent back: {SEND_BACK_LABEL[t.sentBackReason as keyof typeof SEND_BACK_LABEL] ?? t.sentBackReason}</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          <LabActions id={t.id} step={t.status.step} test={t.testName} patient={p.name} code={p.patientCode} sensitive={t.sensitive} doctor={t.requestedBy} />
          {t.status.step === "released_to_doctor" && v && <AmendResult id={t.id} test={t.testName} value={v.text} unit={v.unit ?? ""} doctor={t.requestedBy} />}
        </div>
      </section>

      <section aria-labelledby="history-h">
        <h2 id="history-h" className="font-bold">History</h2>
        <ol className="mt-3 border-l-2 border-line pl-5">
          {events.map((e, i) => (
            <li key={i} className="relative pb-4">
              <span aria-hidden className="absolute top-1.5 -left-[1.6rem] size-3 rounded-full border-2 border-raised bg-accent" />
              <p className="font-bold">
                {e.fromStep === e.toStep ? "Result amended" : STEP_META[e.toStep].label}
              </p>
              <p className="text-sm text-muted">
                {formatTime(e.at)} · {ROLE_LABEL[e.actorRole as Role] ?? e.actorRole}
              </p>
              {e.reason && <p className="text-sm">{e.fromStep === e.toStep ? e.reason.replace(/^Result amended: /, "") : SEND_BACK_LABEL[e.reason as keyof typeof SEND_BACK_LABEL] ?? e.reason}</p>}
            </li>
          ))}
        </ol>
      </section>
    </article>
  );
}

export default function LabTestPage({ params }: { params: Promise<{ testId: string }> }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <TestDetail params={params} />
    </Suspense>
  );
}
