import Link from "next/link";
import { Suspense } from "react";
import { orForbidden } from "@/components/or-forbidden";
import { PageSkeleton } from "@/components/page-skeleton";
import { getTestsByType, listTestTypesPublic } from "@/lib/test-data";
import { ListHeader, TestRows } from "./test-rows";

type Search = Promise<{ type?: string; scope?: string }>;

/** One page for reception, nurse and lab: pick a test type, see its tests. */
export function BrowseByTest({ basePath, searchParams, patientPages }: { basePath: string; searchParams: Search; patientPages: boolean }) {
  return (
    <>
      <ListHeader title="Browse by test" />
      <Suspense fallback={<PageSkeleton />}>
        <Picker basePath={basePath} searchParams={searchParams} patientPages={patientPages} />
      </Suspense>
    </>
  );
}

const CHIP =
  "inline-flex min-h-10 items-center gap-2 rounded-full border px-3 text-sm font-semibold whitespace-nowrap aria-[current=true]:border-accent aria-[current=true]:bg-accent aria-[current=true]:text-accent-ink";

async function Picker({ basePath, searchParams, patientPages }: { basePath: string; searchParams: Search; patientPages: boolean }) {
  const [{ type, scope: rawScope }, types] = await Promise.all([searchParams, orForbidden(listTestTypesPublic())]);
  const scope = rawScope === "all" ? "all" : "open";
  const chosen = types.find((t) => t.id === type);
  const href = (id: string, s = scope) => `${basePath}/by-test?type=${id}${s === "all" ? "&scope=all" : ""}`;
  return (
    <>
      <nav aria-label="Test types" className="mb-6">
        <ul className="flex flex-wrap gap-2">
          {types.map((t) => (
            <li key={t.id}>
              <Link href={href(t.id)} aria-current={t.id === chosen?.id} className={`group ${CHIP} border-line-strong bg-raised text-ink hover:bg-sunken`}>
                {t.canonicalName}
                <span aria-label={`${t.openCount} open`} className="text-muted tabular-nums group-aria-[current=true]:text-accent-ink">
                  {t.openCount}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {chosen ? (
        <>
          <div role="group" aria-label="Which tests" className="mb-4 flex gap-2">
            <Link href={href(chosen.id, "open")} aria-current={scope === "open"} className={`${CHIP} border-line-strong`}>Open</Link>
            <Link href={href(chosen.id, "all")} aria-current={scope === "all"} className={`${CHIP} border-line-strong`}>Last 30 days</Link>
          </div>
          <TestRows
            key={`${chosen.id}-${scope}`}
            caption={scope === "open" ? `${chosen.canonicalName}: open tests, oldest first` : `${chosen.canonicalName}: last 30 days, oldest first`}
            emptyText={scope === "open" ? `No open ${chosen.canonicalName} tests.` : `No ${chosen.canonicalName} tests in the last 30 days.`}
            read={() => getTestsByType(chosen.id, scope)}
            openHref={patientPages ? (r) => `${basePath}/patients/${r.patient.id}` : basePath === "/lab" ? (r) => `/lab/tests/${r.id}` : undefined}
          />
        </>
      ) : (
        <p className="text-muted">Choose a test to see who is waiting for it.</p>
      )}
    </>
  );
}
