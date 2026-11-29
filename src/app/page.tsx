import { DoctorInbox } from "@/components/DoctorInbox";
import { listCases } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const cases = await listCases();
  return <DoctorInbox initialCases={cases} />;
}
