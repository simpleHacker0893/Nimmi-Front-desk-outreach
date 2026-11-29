import { BrowseByTest } from "../../_shared/browse-by-test";

export default function ByTest({ searchParams }: { searchParams: Promise<{ type?: string; scope?: string }> }) {
  return <BrowseByTest basePath="/nurse" searchParams={searchParams} patientPages={true} />;
}
