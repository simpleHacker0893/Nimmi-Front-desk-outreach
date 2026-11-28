import { DataTable, type Column } from "@/components/data-table";

export function ListPage({ title, caption, columns, emptyText }: { title: string; caption: string; columns: Column[]; emptyText: string }) {
  return (
    <>
      <h1 className="mb-6 text-2xl font-bold">{title}</h1>
      <DataTable caption={caption} columns={columns} rows={[]} emptyText={emptyText} />
    </>
  );
}
