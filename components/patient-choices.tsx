"use client";

import { Users } from "lucide-react";
import type { KeyboardEvent } from "react";
import { differingFields, PatientCard, type PatientCardData, type PatientField } from "./patient-card";

const key = (name: string) => name.trim().toLowerCase().replace(/\s+/g, " ");

export function PatientChoices({ patients, fields, hrefBase }: { patients: PatientCardData[]; fields: PatientField[]; hrefBase: string }) {
  const groups = new Map<string, PatientCardData[]>();
  for (const p of patients) groups.set(key(p.name), [...(groups.get(key(p.name)) ?? []), p]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const links = [...e.currentTarget.querySelectorAll<HTMLAnchorElement>("a")];
    const at = links.indexOf(document.activeElement as HTMLAnchorElement);
    const next = links[at + (e.key === "ArrowDown" ? 1 : -1)];
    if (next) {
      e.preventDefault();
      next.focus();
    }
  };

  return (
    <div onKeyDown={onKeyDown}>
      <p aria-live="polite" className="mb-3 text-sm text-muted">
        {patients.length} {patients.length === 1 ? "patient" : "patients"} found
      </p>
      <div className="space-y-4">
        {[...groups.values()].map((group) => {
          const differing = differingFields(group, fields);
          return (
            <section key={group[0].id} aria-label={group.length > 1 ? `Patients named ${group[0].name}` : undefined} className="space-y-2">
              {group.length > 1 && (
                <p role="note" className="flex items-start gap-2 rounded-md border border-old/40 bg-old-soft px-3 py-2 text-ink">
                  <Users aria-hidden className="mt-0.5 size-5 shrink-0 text-old" />
                  <span>
                    <b>{group.length} patients named {group[0].name}.</b> Check age and phone with the patient.
                  </span>
                </p>
              )}
              <ul className="space-y-2">
                {group.map((p) => (
                  <li key={p.id}>
                    <PatientCard patient={p} fields={fields} bold={differing} href={`${hrefBase}/${p.id}`} />
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
