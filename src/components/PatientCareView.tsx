"use client";

import {
  CalendarPlus,
  CheckCircle2,
  CloudSun,
  FileText,
  Image as ImageIcon,
  Mic,
  MicOff,
  Moon,
  Phone,
  Printer,
  Send,
  ShieldAlert,
  Stethoscope,
  Sun,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { blobTo16kHzWavBase64 } from "@/lib/audio-recorder";
import {
  downloadFollowUpIcs,
  formatTimestamp,
  VISIT_STATUS_META,
} from "@/lib/format-utils";
import {
  LANGUAGE_LABELS,
  Language,
  LocalizedMedicineGuide,
  PatientAttachment,
  PatientCase,
  PatientMessage,
} from "@/lib/types";
import { AttachmentPreviewModal } from "./AttachmentModal";
import { ThemeToggle } from "./ThemeToggle";

const UI_STRINGS: Record<
  Language,
  {
    careSummaryLabel: string;
    nextFollowUp: string;
    doctorTimings: string;
    callClinic: string;
    addCalendar: string;
    listen: string;
    stopListening: string;
    printSheet: string;
    medicineSchedule: string;
    morning: string;
    afternoon: string;
    night: string;
    asNeeded: string;
    careSteps: string;
    myRecords: string;
    reportsPhotos: string;
    pastNotes: string;
    noVisitYet: string;
    voiceProblemTitle: string;
    voiceProblemSub: string;
    recordProblemBtn: string;
    stopProblemBtn: string;
    sendProblemBtn: string;
    problemPlaceholder: string;
    savedVoiceAck: string;
  }
> = {
  en: {
    careSummaryLabel: "Your Personal Care Summary",
    nextFollowUp: "Next Visit / Follow-up",
    doctorTimings: "Doctor's Available Timings",
    callClinic: "Call Clinic",
    addCalendar: "Add to Calendar",
    listen: "Listen",
    stopListening: "Stop",
    printSheet: "Print Care Sheet",
    medicineSchedule: "Your Medicine Schedule",
    morning: "Morning",
    afternoon: "Afternoon",
    night: "Night",
    asNeeded: "Only When Needed (SOS)",
    careSteps: "Daily Care Instructions",
    myRecords: "My Records",
    reportsPhotos: "Lab Reports & Photos",
    pastNotes: "Visit History",
    noVisitYet:
      "Your doctor has opened your case. Visit instructions will appear here once finalized.",
    voiceProblemTitle: "Tell Your Doctor Your Problem by Voice",
    voiceProblemSub:
      "Record your symptoms or hold Wispr Flow. Your doctor can replay your exact voice before surgery or OPD and send back clear medicines & timings.",
    recordProblemBtn: "Record Voice Problem",
    stopProblemBtn: "Stop Recording",
    sendProblemBtn: "Send to Doctor",
    problemPlaceholder:
      "Hold Wispr Flow or tap Record Voice Problem to describe how you feel…",
    savedVoiceAck: "Sent! Your doctor can replay your voice note and reply.",
  },
  hi: {
    careSummaryLabel: "आपका व्यक्तिगत देखभाल सारांश",
    nextFollowUp: "अगली जांच / फॉलो-अप",
    doctorTimings: "डॉक्टर से मिलने का समय",
    callClinic: "क्लिनिक को कॉल करें",
    addCalendar: "कैलेंडर में जोड़ें",
    listen: "सुनें (Listen)",
    stopListening: "रोकें",
    printSheet: "प्रिंट करें",
    medicineSchedule: "आपकी दवाइयों का समय",
    morning: "सुबह",
    afternoon: "दोपहर",
    night: "रात",
    asNeeded: "ज़रूरत पड़ने पर (SOS)",
    careSteps: "देखभाल के आसान निर्देश",
    myRecords: "मेरे रिकॉर्ड",
    reportsPhotos: "जांच रिपोर्ट और फ़ोटो",
    pastNotes: "पिछली जांच का इतिहास",
    noVisitYet:
      "आपका केस बन गया है। डॉक्टर द्वारा नोट पूरा करने पर निर्देश यहाँ दिखेंगे।",
    voiceProblemTitle: "अपनी समस्या डॉक्टर को आवाज़ में बताएं",
    voiceProblemSub:
      "बोलकर रिकॉर्ड करें या Wispr Flow का उपयोग करें। डॉक्टर आपकी पूरी आवाज़ सुनकर सही दवाइयां और सलाह भेज सकेंगे।",
    recordProblemBtn: "आवाज़ रिकॉर्ड करें",
    stopProblemBtn: "रिकॉर्डिंग रोकें",
    sendProblemBtn: "डॉक्टर को भेजें",
    problemPlaceholder:
      "बोलकर रिकॉर्ड करें या Wispr Flow से अपनी तकलीफ़ लिखें…",
    savedVoiceAck: "भेज दिया गया! डॉक्टर आपकी आवाज़ सुनकर जवाब देंगे।",
  },
  te: {
    careSummaryLabel: "మీ వ్యక్తిగత ఆరోగ్య సారాంశం",
    nextFollowUp: "తదుపరి పరీక్ష / ఫాలో-అప్",
    doctorTimings: "డాక్టర్ అందుబాటు సమయాలు",
    callClinic: "క్లినిక్‌కు కాల్ చేయండి",
    addCalendar: "క్యాలెండర్‌లో చేర్చండి",
    listen: "వినండి (Listen)",
    stopListening: "ఆపండి",
    printSheet: "ప్రింట్ చేయండి",
    medicineSchedule: "మీ మందుల సమయ పట్టిక",
    morning: "ఉదయం",
    afternoon: "మధ్యాహ్నం",
    night: "రాత్రి",
    asNeeded: "అవసరమైనప్పుడు మాత్రమే (SOS)",
    careSteps: "రోజువారీ జాగ్రత్తలు",
    myRecords: "నా రికార్డులు",
    reportsPhotos: "ల్యాబ్ రిపోర్టులు & ఫోటోలు",
    pastNotes: "గత సందర్శన వివరాలు",
    noVisitYet:
      "మీ కేసు నమోదైంది. డాక్టర్ సూచనలు సేవ్ చేసిన వెంటనే ఇక్కడ కనిపిస్తాయి.",
    voiceProblemTitle: "మీ సమస్యను డాక్టర్‌కు వాయిస్ ద్వారా చెప్పండి",
    voiceProblemSub:
      "మీ లక్షణాలను వాయిస్‌లో రికార్డ్ చేయండి లేదా Wispr Flow వాడండి. డాక్టర్ మీ వాయిస్ విని మందులు & సూచనలు పంపుతారు.",
    recordProblemBtn: "వాయిస్ రికార్డ్ చేయండి",
    stopProblemBtn: "రికార్డింగ్ ఆపండి",
    sendProblemBtn: "డాక్టర్‌కు పంపండి",
    problemPlaceholder:
      "మీ సమస్యను రికార్డ్ చేయండి లేదా Wispr Flow తో చెప్పండి…",
    savedVoiceAck: "పంపబడింది! డాక్టర్ మీ వాయిస్ విని సమాధానం ఇస్తారు.",
  },
};

export function PatientCareView({
  patientCase,
  initialLang,
}: {
  patientCase: PatientCase;
  initialLang?: Language;
}) {
  const [language, setLanguage] = useState<Language>(
    initialLang || patientCase.preferredLanguage || "en"
  );
  const [speaking, setSpeaking] = useState(false);
  const [previewAttachment, setPreviewAttachment] =
    useState<PatientAttachment | null>(null);
  const [messages, setMessages] = useState<PatientMessage[]>(
    patientCase.messages
  );
  const [problemText, setProblemText] = useState("");
  const [recordedAudioUrl, setRecordedAudioUrl] = useState<string | undefined>(
    undefined
  );
  const [recordedDuration, setRecordedDuration] = useState<number>(0);
  const [transcriptionEngine, setTranscriptionEngine] = useState<
    string | undefined
  >(undefined);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [sendingProblem, setSendingProblem] = useState(false);
  const [sentAck, setSentAck] = useState(false);
  const [voiceError, setVoiceError] = useState("");

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const durationRef = useRef<number>(0);

  const latestVisit = patientCase.visits[0] || null;
  const summary =
    latestVisit?.structured.summaries[language] ||
    latestVisit?.structured.summaries.en ||
    null;

  const t = UI_STRINGS[language];

  const groupedMedicines = useMemo(() => {
    const groups: {
      morning: LocalizedMedicineGuide[];
      afternoon: LocalizedMedicineGuide[];
      night: LocalizedMedicineGuide[];
      sos: LocalizedMedicineGuide[];
    } = { morning: [], afternoon: [], night: [], sos: [] };

    if (!summary) return groups;

    for (const m of summary.medicineGuide) {
      if (m.timingSlots.includes("morning")) groups.morning.push(m);
      if (m.timingSlots.includes("afternoon")) groups.afternoon.push(m);
      if (m.timingSlots.includes("night")) groups.night.push(m);
      if (m.timingSlots.length === 0) groups.sos.push(m);
    }
    return groups;
  }, [summary]);

  const handleListen = () => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    if (!summary) return;

    const spokenText = [
      summary.greeting,
      summary.summaryText,
      ...summary.medicineGuide.map(
        (m) => `${m.name}, ${m.dose}, ${m.scheduleText}, ${m.relationText}`
      ),
      ...summary.careInstructions,
      summary.followUpNote,
      summary.redFlagsTitle,
      ...summary.redFlags,
    ].join(". ");

    const utter = new SpeechSynthesisUtterance(spokenText);
    utter.lang = LANGUAGE_LABELS[language].speechLang;
    utter.rate = 0.94;
    utter.onend = () => setSpeaking(false);
    utter.onerror = () => setSpeaking(false);
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utter);
    setSpeaking(true);
  };

  const nextVisitText =
    latestVisit?.structured.followUpDate ||
    patientCase.nextFollowUp ||
    "Follow clinic timings below";

  const timingsText =
    latestVisit?.structured.consultTimings || patientCase.availableTimings;

  const toggleRecordProblem = async () => {
    if (isRecording) {
      mediaRecorderRef.current?.stop();
      if (timerRef.current) clearInterval(timerRef.current);
      setIsRecording(false);
      return;
    }

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setVoiceError("Microphone not supported in this browser.");
      return;
    }

    try {
      setVoiceError("");
      setSentAck(false);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      chunksRef.current = [];
      const recorder = new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        if (blob.size < 400) return;

        setIsTranscribing(true);
        try {
          const wavBase64 = await blobTo16kHzWavBase64(blob);
          const audioUrl = `data:audio/wav;base64,${wavBase64}`;
          setRecordedAudioUrl(audioUrl);
          setRecordedDuration(durationRef.current || 1);

          const res = await fetch("/api/transcribe", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              audioBase64: wavBase64,
              mimeType: "audio/wav",
              patientName: patientCase.name,
              existingText: problemText,
            }),
          });
          if (res.ok) {
            const data = await res.json();
            if (data.text) {
              setProblemText((prev) =>
                (prev ? prev.trim() + " " : "") + data.text.trim()
              );
              setTranscriptionEngine(data.engine);
            }
          }
        } catch {
          setVoiceError("Audio recorded! Tap Send to Doctor to share.");
        } finally {
          setIsTranscribing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      durationRef.current = 0;
      setRecordedDuration(0);
      recorder.start();
      setIsRecording(true);
      timerRef.current = setInterval(() => {
        durationRef.current += 1;
        setRecordedDuration(durationRef.current);
      }, 1000);
    } catch {
      setVoiceError("Microphone permission denied.");
    }
  };

  const handleSendProblem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!problemText.trim() && !recordedAudioUrl) return;
    setSendingProblem(true);
    setVoiceError("");
    try {
      const res = await fetch(`/api/share/${patientCase.shareToken}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: problemText.trim(),
          audioDataUrl: recordedAudioUrl,
          durationSec: recordedDuration || undefined,
          language,
          transcriptionEngine,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not send");
      setMessages((prev) => [...prev, data.message]);
      setProblemText("");
      setRecordedAudioUrl(undefined);
      setRecordedDuration(0);
      setSentAck(true);
    } catch (err) {
      setVoiceError(err instanceof Error ? err.message : "Failed to send");
    } finally {
      setSendingProblem(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F0FDFA] dark:bg-[#091315] text-[#0F172A] dark:text-slate-100 pb-14">
      {/* Top Bar */}
      <header className="no-print sticky top-0 z-20 bg-white/95 dark:bg-[#0F1D21]/95 backdrop-blur-md border-b border-teal-900/10 dark:border-slate-800 px-4 py-3">
        <div className="max-w-3xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <div className="h-10 w-10 rounded-2xl bg-[#0F766E] text-white flex items-center justify-center">
              <Stethoscope className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                OkDoc · {patientCase.clinicName}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {patientCase.doctorName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl bg-teal-50 dark:bg-slate-900 p-1 border border-teal-700/15">
              {(["en", "hi", "te"] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => {
                    if (speaking) {
                      window.speechSynthesis?.cancel();
                      setSpeaking(false);
                    }
                    setLanguage(code);
                  }}
                  className={`min-h-10 px-3 rounded-lg text-xs font-bold transition-colors ${
                    language === code
                      ? "bg-[#0F766E] text-white"
                      : "text-slate-700 dark:text-slate-300"
                  }`}
                >
                  {LANGUAGE_LABELS[code].nativeName}
                </button>
              ))}
            </div>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 pt-5 space-y-5">
        {/* Hero Card: Next Visit + Doctor Timings + Call / Calendar + Listen */}
        <section className="rounded-2xl bg-[#0F766E] text-white p-5 sm:p-6 shadow-md space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-wider text-teal-100 font-semibold">
                {t.careSummaryLabel}
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold mt-1">
                {patientCase.name}, {patientCase.age}Y
              </h1>
            </div>

            <div className="no-print flex items-center gap-2">
              {summary && (
                <button
                  type="button"
                  onClick={handleListen}
                  className="min-h-12 px-4 rounded-xl bg-white text-[#0F766E] font-bold text-sm inline-flex items-center gap-2 shadow-xs hover:bg-teal-50"
                >
                  {speaking ? (
                    <>
                      <VolumeX className="w-5 h-5" /> {t.stopListening}
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-5 h-5" /> {t.listen}
                    </>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => window.print()}
                className="min-h-12 px-3.5 rounded-xl bg-teal-800/80 hover:bg-teal-900 text-white text-sm font-semibold inline-flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4" />
                <span className="hidden sm:inline">{t.printSheet}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-white/10 rounded-2xl p-4">
            <div>
              <p className="text-xs font-semibold text-teal-100 uppercase tracking-wide">
                {t.nextFollowUp}
              </p>
              <p className="text-base sm:text-lg font-bold mt-0.5">
                {nextVisitText}
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold text-teal-100 uppercase tracking-wide">
                {t.doctorTimings}
              </p>
              <p className="text-sm sm:text-base font-medium mt-0.5 text-teal-50">
                {timingsText}
              </p>
            </div>
          </div>

          <div className="no-print flex flex-wrap gap-2.5">
            <a
              href={`tel:${patientCase.phone.replace(/\s+/g, "")}`}
              className="min-h-12 flex-1 sm:flex-none px-4 rounded-xl bg-white/15 hover:bg-white/25 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              <Phone className="w-4 h-4" /> {t.callClinic}
            </a>
            <button
              type="button"
              onClick={() =>
                downloadFollowUpIcs({
                  patientName: patientCase.name,
                  doctorName: patientCase.doctorName,
                  clinicName: patientCase.clinicName,
                  followUpText: nextVisitText,
                  timings: timingsText,
                })
              }
              className="min-h-12 flex-1 sm:flex-none px-4 rounded-xl bg-white/15 hover:bg-white/25 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              <CalendarPlus className="w-4 h-4" /> {t.addCalendar}
            </button>
          </div>
        </section>

        {!summary ? (
          <div className="rounded-2xl bg-white dark:bg-[#0F1D21] border border-teal-900/10 dark:border-slate-800 p-6 text-center text-base text-slate-600 dark:text-slate-300">
            {t.noVisitYet}
          </div>
        ) : (
          <>
            {/* Plain-language Summary */}
            <section className="rounded-2xl bg-white dark:bg-[#0F1D21] border border-teal-900/10 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-2">
              <p className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {summary.greeting}
              </p>
              <p className="text-base sm:text-lg leading-relaxed text-slate-800 dark:text-slate-200">
                {summary.summaryText}
              </p>
            </section>

            {/* Medicine Schedule Grouped Morning / Afternoon / Night */}
            <section className="rounded-2xl bg-white dark:bg-[#0F1D21] border border-teal-900/10 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-4">
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {t.medicineSchedule}
              </h2>

              <div className="space-y-4">
                {(
                  [
                    {
                      key: "morning",
                      title: t.morning,
                      items: groupedMedicines.morning,
                      icon: <Sun className="w-5 h-5 text-amber-500" />,
                      bg: "bg-amber-50/70 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800/60",
                    },
                    {
                      key: "afternoon",
                      title: t.afternoon,
                      items: groupedMedicines.afternoon,
                      icon: <CloudSun className="w-5 h-5 text-orange-500" />,
                      bg: "bg-orange-50/60 dark:bg-orange-950/20 border-orange-200 dark:border-orange-800/60",
                    },
                    {
                      key: "night",
                      title: t.night,
                      items: groupedMedicines.night,
                      icon: <Moon className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />,
                      bg: "bg-indigo-50/60 dark:bg-indigo-950/20 border-indigo-200 dark:border-indigo-800/60",
                    },
                    {
                      key: "sos",
                      title: t.asNeeded,
                      items: groupedMedicines.sos,
                      icon: <Stethoscope className="w-5 h-5 text-[#0F766E]" />,
                      bg: "bg-teal-50/70 dark:bg-teal-950/20 border-teal-200 dark:border-teal-800/60",
                    },
                  ] as const
                )
                  .filter((grp) => grp.items.length > 0)
                  .map((grp) => (
                    <div
                      key={grp.key}
                      className={`rounded-2xl border p-4 space-y-2.5 ${grp.bg}`}
                    >
                      <div className="flex items-center gap-2 font-bold text-base text-slate-900 dark:text-slate-100">
                        {grp.icon}
                        <span>{grp.title}</span>
                      </div>
                      <div className="space-y-2">
                        {grp.items.map((m, idx) => (
                          <div
                            key={idx}
                            className="rounded-xl bg-white dark:bg-slate-900/90 p-3.5 border border-slate-200/80 dark:border-slate-800"
                          >
                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                              <span className="text-base font-bold text-slate-900 dark:text-slate-100">
                                {m.name}
                              </span>
                              <span className="text-sm font-semibold text-[#0F766E] dark:text-teal-300">
                                {m.dose} · {m.durationText}
                              </span>
                            </div>
                            <p className="text-sm font-medium text-slate-700 dark:text-slate-300 mt-1">
                              {m.relationText}
                              {m.instructions ? ` — ${m.instructions}` : ""}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
              </div>
            </section>

            {/* Plain-language Care Instructions */}
            {summary.careInstructions.length > 0 && (
              <section className="rounded-2xl bg-white dark:bg-[#0F1D21] border border-teal-900/10 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-3">
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  {t.careSteps}
                </h2>
                <ul className="space-y-2.5 text-base leading-relaxed text-slate-800 dark:text-slate-200">
                  {summary.careInstructions.map((step, idx) => (
                    <li key={idx} className="flex items-start gap-3">
                      <span className="mt-1.5 h-2.5 w-2.5 rounded-full bg-[#0F766E] shrink-0" />
                      <span>{step}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Red "Go to hospital if..." Card */}
            {summary.redFlags.length > 0 && (
              <section className="rounded-2xl bg-red-50 dark:bg-red-950/30 border-2 border-[#DC2626] p-5 sm:p-6 space-y-2.5">
                <div className="flex items-center gap-2 text-[#DC2626] dark:text-red-400">
                  <ShieldAlert className="w-6 h-6 shrink-0" />
                  <h2 className="text-lg font-bold">{summary.redFlagsTitle}</h2>
                </div>
                <ul className="space-y-2 text-base font-medium text-red-950 dark:text-red-200">
                  {summary.redFlags.map((flag, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <span className="font-bold">•</span>
                      <span>{flag}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}

        {/* My Records (Reports, Photos, Past Notes) */}
        <section className="rounded-2xl bg-white dark:bg-[#0F1D21] border border-teal-900/10 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-4">
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            {t.myRecords}
          </h2>

          {patientCase.attachments.length > 0 && (
            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {t.reportsPhotos}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {patientCase.attachments.map((att) => (
                  <button
                    key={att.id}
                    type="button"
                    onClick={() => setPreviewAttachment(att)}
                    className="min-h-16 text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 p-3.5 flex items-center gap-3 hover:border-[#0F766E] transition-colors"
                  >
                    <span className="h-11 w-11 rounded-xl bg-teal-100 dark:bg-teal-950 text-[#0F766E] dark:text-teal-300 flex items-center justify-center shrink-0">
                      {att.kind === "wound_photo" ? (
                        <ImageIcon className="w-5 h-5" />
                      ) : (
                        <FileText className="w-5 h-5" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                        {att.title}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {att.summaryTag || formatTimestamp(att.uploadedAt)}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {patientCase.visits.length > 0 && (
            <div className="space-y-2.5 pt-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {t.pastNotes}
              </p>
              <div className="space-y-2.5">
                {patientCase.visits.map((v) => {
                  const meta = VISIT_STATUS_META[v.status];
                  const localized =
                    v.structured.summaries[language] ||
                    v.structured.summaries.en;
                  return (
                    <details
                      key={v.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 group"
                    >
                      <summary className="list-none cursor-pointer space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                            {v.structured.diagnosis}
                          </span>
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${meta.className}`}
                          >
                            {meta.label}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500">
                          {formatTimestamp(v.updatedAt)} · Tap for details
                        </p>
                      </summary>
                      {localized && (
                        <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 text-sm text-slate-700 dark:text-slate-300">
                          <p>{localized.summaryText}</p>
                          {localized.medicineGuide.length > 0 && (
                            <ul className="list-disc pl-5 text-xs space-y-1">
                              {localized.medicineGuide.map((m, idx) => (
                                <li key={idx}>
                                  <strong>{m.name}</strong> ({m.dose}) —{" "}
                                  {m.scheduleText}, {m.durationText}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )}
                    </details>
                  );
                })}
              </div>
            </div>
          )}
          {messages.length > 0 && (
            <div className="space-y-2.5 pt-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Your Voice &amp; Text Updates ({messages.length})
              </p>
              <div className="space-y-2.5">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-3.5 space-y-2"
                  >
                    {m.audioDataUrl && (
                      <audio
                        controls
                        preload="metadata"
                        src={m.audioDataUrl}
                        className="w-full h-10"
                      />
                    )}
                    <p className="text-sm text-slate-800 dark:text-slate-200">
                      {m.text}
                    </p>
                    <p
                      suppressHydrationWarning
                      className="text-xs text-slate-500"
                    >
                      {formatTimestamp(m.sentAt)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Patient Voice Problem Recording Card */}
        <section className="no-print rounded-2xl bg-white dark:bg-[#0F1D21] border border-teal-700/20 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {t.voiceProblemTitle}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
              {t.voiceProblemSub}
            </p>
          </div>

          <form onSubmit={handleSendProblem} className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={isTranscribing}
                onClick={toggleRecordProblem}
                className={`min-h-12 px-4 rounded-xl text-sm font-semibold inline-flex items-center gap-2 transition-colors ${
                  isRecording
                    ? "bg-red-600 hover:bg-red-700 text-white animate-pulse"
                    : "bg-teal-50 dark:bg-teal-950/60 text-[#0F766E] dark:text-teal-300 border border-teal-700/25 hover:bg-teal-100"
                }`}
              >
                {isRecording ? (
                  <>
                    <MicOff className="w-4 h-4" />
                    {t.stopProblemBtn} (0:{String(recordedDuration).padStart(2, "0")})
                  </>
                ) : (
                  <>
                    <Mic className="w-4 h-4" />
                    {isTranscribing ? "Transcribing…" : t.recordProblemBtn}
                  </>
                )}
              </button>

              {recordedAudioUrl && !isRecording && (
                <audio
                  controls
                  src={recordedAudioUrl}
                  className="h-11 flex-1 min-w-[200px]"
                />
              )}
            </div>

            <textarea
              rows={3}
              value={problemText}
              onChange={(e) => setProblemText(e.target.value)}
              placeholder={t.problemPlaceholder}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3 text-base text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]"
            />

            {voiceError && (
              <p className="text-sm font-medium text-[#DC2626]">{voiceError}</p>
            )}
            {sentAck && (
              <div className="rounded-xl bg-green-50 dark:bg-green-950/30 border border-green-300 p-3 flex items-center gap-2 text-sm font-semibold text-[#16A34A] dark:text-green-300">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{t.savedVoiceAck}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={
                sendingProblem ||
                isRecording ||
                (!problemText.trim() && !recordedAudioUrl)
              }
              className="min-h-12 w-full sm:w-auto px-6 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              {sendingProblem ? "Sending…" : t.sendProblemBtn}
            </button>
          </form>
        </section>
      </main>

      <AttachmentPreviewModal
        attachment={previewAttachment}
        onClose={() => setPreviewAttachment(null)}
      />
    </div>
  );
}
