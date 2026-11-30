import Link from "next/link";
import { PatientCareView } from "@/components/PatientCareView";
import { sanitizeCaseForPatient } from "@/lib/auth";
import { getCaseByShareToken } from "@/lib/store";
import { Language } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function PatientSharePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ lang?: string }>;
}) {
  const { token } = await params;
  const { lang } = await searchParams;
  const patientCase = await getCaseByShareToken(token);

  if (!patientCase) {
    return (
      <div className="min-h-screen bg-[#F1F5F9] dark:bg-[#090E17] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl bg-white dark:bg-[#101827] ring-1 ring-slate-900/10 dark:ring-white/10 p-6 text-center space-y-3 shadow-card">
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            Care Link Not Found
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            This OkDoc patient link may have expired or been entered incorrectly.
          </p>
          <Link
            href="/"
            className="inline-flex min-h-12 items-center justify-center px-5 rounded-xl bg-[#0052CC] hover:bg-[#0041A8] text-white text-sm font-semibold"
          >
            Go to OkDoc Doctor Workspace
          </Link>
        </div>
      </div>
    );
  }

  const initialLang: Language | undefined =
    lang === "en" || lang === "hi" || lang === "te" ? lang : undefined;

  return (
    <PatientCareView
      patientCase={sanitizeCaseForPatient(patientCase)}
      initialLang={initialLang}
    />
  );
}
