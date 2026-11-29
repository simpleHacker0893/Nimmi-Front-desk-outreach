"use client";

import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { useState, type ReactNode } from "react";
import { ButtonLink } from "./button";
import { ErrorPanel } from "./states";

export type Column = { key: string; header: string; sortable?: boolean };
// Cells arrive pre-rendered: render functions cannot cross the server/client boundary.
export type Row = {
  id: string;
  cells: Record<string, ReactNode>;
  sort?: Record<string, string | number>;
  /** ariaLabel names the row, e.g. "Open Baraka Otieno": the visible label alone repeats on every row. */
  action?: { label: string; href: string; ariaLabel?: string };
};

type Props = {
  caption: string;
  columns: Column[];
  rows: Row[];
  emptyText: string;
  state?: "ready" | "loading" | "error";
};

export function DataTable({ caption, columns, rows, emptyText, state = "ready" }: Props) {
  const [sort, setSort] = useState<{ key: string; dir: "ascending" | "descending" } | null>(null);
  const hasAction = rows.some((r) => r.action);

  if (state === "error") return <ErrorPanel />;

  const sorted = sort
    ? [...rows].sort((a, b) => {
        const x = a.sort?.[sort.key] ?? "";
        const y = b.sort?.[sort.key] ?? "";
        const c = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
        return sort.dir === "ascending" ? c : -c;
      })
    : rows;

  const cycle = (key: string) =>
    setSort((s) => (s?.key === key ? { key, dir: s.dir === "ascending" ? "descending" : "ascending" } : { key, dir: "ascending" }));

  return (
    <div aria-busy={state === "loading"} className="overflow-hidden rounded-lg border border-line bg-raised">
      <table className="w-full border-collapse text-left max-sm:block">
        <caption className="px-4 py-3 text-left font-bold max-sm:block">{caption}</caption>
        <thead className="border-y border-line bg-sunken text-sm text-muted max-sm:sr-only">
          <tr>
            {columns.map((c) => {
              const dir = sort?.key === c.key ? sort.dir : undefined;
              const Icon = dir === "ascending" ? ArrowUp : dir === "descending" ? ArrowDown : ArrowUpDown;
              return (
                <th key={c.key} scope="col" aria-sort={c.sortable ? (dir ?? "none") : undefined} className="px-4 py-2 font-bold">
                  {c.sortable ? (
                    <button type="button" onClick={() => cycle(c.key)} className="-mx-1 inline-flex min-h-9 items-center gap-1 rounded px-1 hover:text-ink">
                      {c.header}
                      <Icon aria-hidden className="size-3.5" />
                    </button>
                  ) : (
                    c.header
                  )}
                </th>
              );
            })}
            {hasAction && (
              <th scope="col" className="px-4 py-2">
                <span className="sr-only">Action</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody className="max-sm:block">
          {state === "loading" ? (
            [0, 1, 2].map((i) => (
              <tr key={i} className="border-b border-line last:border-0 max-sm:block">
                <td colSpan={columns.length + (hasAction ? 1 : 0)} className="px-4 py-3 max-sm:block">
                  <span className="block h-5 animate-pulse rounded bg-sunken" />
                  <span className="sr-only">Loading…</span>
                </td>
              </tr>
            ))
          ) : sorted.length === 0 ? (
            <tr className="max-sm:block">
              <td colSpan={columns.length + (hasAction ? 1 : 0)} className="px-4 py-8 text-center text-muted max-sm:block">
                {emptyText}
              </td>
            </tr>
          ) : (
            sorted.map((row) => (
              <tr key={row.id} className="border-b border-line last:border-0 hover:bg-sunken/60 max-sm:block max-sm:px-4 max-sm:py-3">
                {columns.map((c) => (
                  <td
                    key={c.key}
                    data-label={c.header}
                    className="px-4 py-3 align-top max-sm:flex max-sm:has-[>div:empty]:hidden max-sm:gap-3 max-sm:px-0 max-sm:py-1 max-sm:before:w-28 max-sm:before:shrink-0 max-sm:before:text-sm max-sm:before:text-muted max-sm:before:content-[attr(data-label)]"
                  >
                    <div>{row.cells[c.key]}</div>
                  </td>
                ))}
                {hasAction && (
                  <td className="px-4 py-3 text-right align-top max-sm:block max-sm:px-0 max-sm:pt-2 max-sm:text-left">
                    {row.action && (
                      <ButtonLink variant="secondary" size="sm" href={row.action.href} aria-label={row.action.ariaLabel}>
                        {row.action.label}
                      </ButtonLink>
                    )}
                  </td>
                )}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
