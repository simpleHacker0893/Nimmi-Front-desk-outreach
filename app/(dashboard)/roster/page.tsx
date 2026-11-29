import { Suspense } from "react";
import { orForbidden } from "@/components/or-forbidden";
import { PageSkeleton } from "@/components/page-skeleton";
import { ROLE_LABEL } from "@/components/role-label";
import { SHIFT_LABEL, SHIFTS } from "@/lib/care";
import { getRoster, ROSTER_ROLES, type RosterCell } from "@/lib/roster";
import { RosterCellEditor } from "./roster-editor";
import { SuggestChange, SuggestionList } from "./roster-suggestions";

const dayFmt = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const dayLabel = (iso: string) => dayFmt.format(new Date(`${iso}T00:00:00Z`));

function Names({ cell }: { cell: RosterCell }) {
  if (cell.staff.length === 0) return <p className="text-sm text-muted">Nobody rostered</p>;
  return (
    <dl className="space-y-1 text-sm">
      {ROSTER_ROLES.map((role) => {
        const people = cell.staff.filter((s) => s.role === role);
        return people.length ? (
          <div key={role}>
            <dt className="inline font-bold">{ROLE_LABEL[role]}: </dt>
            <dd className="inline">
              {people.map((p, i) => (
                <span key={p.userId}>
                  {i > 0 && ", "}
                  {p.mine ? <mark className="rounded bg-accent-soft px-1 font-bold text-ink">{p.name} (you)</mark> : p.name}
                </span>
              ))}
            </dd>
          </div>
        ) : null;
      })}
    </dl>
  );
}

async function Week() {
  const roster = await orForbidden(getRoster());
  const isNow = (c: RosterCell) => c.date === roster.now.date && c.shift === roster.now.shift;
  const current = roster.cells.find(isNow);
  const mine = roster.cells.filter((c) => c.staff.some((s) => s.mine));
  return (
    <>
      <section aria-labelledby="now" className="mb-6 rounded-lg border-2 border-accent bg-raised p-5">
        <h2 id="now" className="text-lg font-bold">
          On duty now · {dayLabel(roster.now.date)}, {SHIFT_LABEL[roster.now.shift]}
        </h2>
        <div className="mt-2">{current && <Names cell={current} />}</div>
      </section>
      <section aria-labelledby="mine" className="mb-6">
        <h2 id="mine" className="mb-2 text-lg font-bold">Your shifts</h2>
        {mine.length ? (
          <ul className="flex flex-wrap gap-2">
            {mine.map((c) => (
              <li key={`${c.date}-${c.shift}`} className="rounded-full border border-line bg-raised px-3 py-1 text-sm">
                {dayLabel(c.date)}, {c.shift}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted">You have no shifts this week.</p>
        )}
      </section>
      {(roster.canEdit || roster.canSuggest) && (
        <section aria-labelledby="suggestions" className="mb-6">
          <h2 id="suggestions" className="mb-2 text-lg font-bold">
            {roster.canEdit ? "Suggestions to decide" : "Your suggestions"}
          </h2>
          {roster.suggestions.length ? (
            <SuggestionList decide={roster.canEdit} suggestions={roster.suggestions.map((s) => ({ ...s, slot: `${dayLabel(s.date)}, ${s.shift}` }))} />
          ) : (
            <p className="text-muted">
              {roster.canEdit ? "No open suggestions." : "To ask for a swap, cover or time off, use Suggest on a shift. The nurse in charge decides."}
            </p>
          )}
        </section>
      )}
      <div className="overflow-x-auto rounded-lg border border-line">
        <table className="w-full min-w-[720px] border-collapse bg-raised text-left">
          <caption className="sr-only">Duty roster, yesterday to the next 7 days: who works each shift</caption>
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className="p-3">Day</th>
              {SHIFTS.map((s) => (
                <th key={s} scope="col" className="p-3">
                  {SHIFT_LABEL[s]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {roster.days.map((date) => (
              <tr key={date} className="border-b border-line align-top last:border-0">
                <th scope="row" className="whitespace-nowrap p-3">
                  {dayLabel(date)}
                </th>
                {roster.cells
                  .filter((c) => c.date === date)
                  .map((c) => (
                    <td
                      key={c.shift}
                      className={`p-3 ${isNow(c) ? "bg-accent-soft outline-2 -outline-offset-2 outline-accent" : ""}`}
                      aria-current={isNow(c) ? "time" : undefined}
                    >
                      {isNow(c) && <p className="mb-1 text-xs font-bold uppercase tracking-wide text-accent">On duty now</p>}
                      <Names cell={c} />
                      {roster.canEdit && <RosterCellEditor cell={c} everyone={roster.everyone} label={`${dayLabel(c.date)}, ${c.shift}`} />}
                      {roster.canSuggest && <SuggestChange cell={c} everyone={roster.everyone} label={`${dayLabel(c.date)}, ${c.shift}`} />}
                    </td>
                  ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export default function RosterPage() {
  return (
    <>
      <h1 className="mb-2 text-2xl font-bold">Duty roster</h1>
      <p className="mb-6 text-muted">
        Who works each shift. New patients go to the nurse and doctor on duty with the fewest open visits. Only the nurse in charge changes the roster; nurses and doctors can suggest a change.
      </p>
      <Suspense fallback={<PageSkeleton />}>
        <Week />
      </Suspense>
    </>
  );
}
