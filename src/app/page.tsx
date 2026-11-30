import { DoctorInbox } from "@/components/DoctorInbox";
import { DoctorLoginGate } from "@/components/DoctorLoginGate";
import { isDoctorAuthenticatedServer } from "@/lib/auth";
import { listCases } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const authed = await isDoctorAuthenticatedServer();
  if (!authed) {
    return <DoctorLoginGate />;
  }

  const cases = await listCases();
  const wisprFlowConfigured = Boolean(process.env.WISPR_FLOW_API_KEY?.trim());
  return (
    <DoctorInbox
      initialCases={cases}
      wisprFlowConfigured={wisprFlowConfigured}
    />
  );
}
