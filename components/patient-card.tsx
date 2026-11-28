import Link from "next/link";

// Structurally matches PatientIdentity in 02-design §3. Which fields arrive is decided on the
// server per role (03-ux §11): the card never receives a field the role can't see.
export type PatientCardData = {
  id: string;
  name: string;
  age?: number;
  sex?: string;
  phone?: string;
  phoneLast4?: string;
  nationalIdLast4?: string | null;
  shaLast4?: string | null;
  patientCode?: string;
};

export type PatientField = "age" | "phone" | "phoneLast4" | "nationalId" | "sha" | "code";

export function fieldText(p: PatientCardData, field: PatientField): string | null {
  switch (field) {
    case "age":
      return p.age == null ? null : `${p.age} y${p.sex ? ` · ${p.sex}` : ""}`;
    case "phone":
      return p.phone ?? null;
    case "phoneLast4":
      return p.phoneLast4 ? `Phone •••• ${p.phoneLast4}` : null;
    case "nationalId":
      return p.nationalIdLast4 === undefined ? null : p.nationalIdLast4 ? `ID •••• ${p.nationalIdLast4}` : "No national ID";
    case "sha":
      return p.shaLast4 === undefined ? null : p.shaLast4 ? `SHA •••• ${p.shaLast4}` : "No SHA number";
    case "code":
      return p.patientCode ? `Code ${p.patientCode}` : null;
  }
}

export function differingFields(group: PatientCardData[], fields: PatientField[]): PatientField[] {
  if (group.length < 2) return [];
  return fields.filter((f) => new Set(group.map((p) => fieldText(p, f))).size > 1);
}

type Props = {
  patient: PatientCardData;
  fields: PatientField[];
  bold?: PatientField[];
  href?: string;
  as?: "header";
};

export function PatientCard({ patient, fields, bold = [], href, as }: Props) {
  const Name = as === "header" ? "h2" : "p";
  const body = (
    <>
      <Name className={`font-bold text-ink ${as === "header" ? "text-2xl" : "text-lg"}`}>{patient.name}</Name>
      <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-muted">
        {fields.map((f) => {
          const text = fieldText(patient, f);
          if (!text) return null;
          const strong = bold.includes(f);
          return (
            <li key={f} className={`tabular-nums ${strong ? "font-bold text-ink" : ""}`}>
              {f === "code" ? (
                <>
                  Code <span className="font-mono">{patient.patientCode}</span>
                </>
              ) : (
                text
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
  const box = "block rounded-lg border border-line bg-raised p-4";
  if (href)
    return (
      <Link href={href} className={`${box} hover:border-line-strong hover:bg-sunken`}>
        {body}
      </Link>
    );
  return <div className={box}>{body}</div>;
}
