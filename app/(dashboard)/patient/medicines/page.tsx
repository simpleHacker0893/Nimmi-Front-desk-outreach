import { Suspense } from "react";
import { orForbidden } from "@/components/or-forbidden";
import { PageSkeleton } from "@/components/page-skeleton";
import { getMyMedicines } from "@/lib/test-data";
import { MedicineList } from "../../_shared/medicine-list";

async function MyMedicinesContent() {
  const prescriptions = await orForbidden(getMyMedicines());
  return prescriptions.length === 0 ? <p className="text-muted">You have no medicines from the hospital yet.</p> : <MedicineList prescriptions={prescriptions} />;
}

export default function MyMedicines() {
  return (
    <>
      <h1 className="mb-6 text-2xl font-bold">My medicines</h1>
      <Suspense fallback={<PageSkeleton />}>
        <MyMedicinesContent />
      </Suspense>
      <p className="mt-6 text-muted">Questions about your medicines? Ask your nurse or doctor.</p>
    </>
  );
}
