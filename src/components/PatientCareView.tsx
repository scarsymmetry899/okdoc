"use client";

import {
  Bell,
  CalendarPlus,
  CheckCircle2,
  CloudSun,
  FileText,
  FlaskConical,
  Mic,
  MicOff,
  Moon,
  Phone,
  Plus,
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
  downloadMedicineRemindersIcs,
  formatTimestamp,
  TEST_CATEGORY_META,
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
import {
  AttachmentPreviewModal,
  UploadAttachmentModal,
} from "./AttachmentModal";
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
    careSummaryLabel: "Personal Care Summary",
    nextFollowUp: "Next visit / follow-up",
    doctorTimings: "Doctor's available timings",
    callClinic: "Call clinic",
    addCalendar: "Add to calendar",
    listen: "Listen",
    stopListening: "Stop",
    printSheet: "Print care sheet",
    medicineSchedule: "Your medicine schedule",
    morning: "Morning",
    afternoon: "Afternoon",
    night: "Night",
    asNeeded: "Only when needed (SOS)",
    careSteps: "Daily care instructions",
    myRecords: "My records",
    reportsPhotos: "Lab reports & photos",
    pastNotes: "Visit history",
    noVisitYet:
      "Your doctor has opened your case. Visit instructions will appear here once finalized.",
    voiceProblemTitle: "Tell Your Doctor Your Problem by Voice",
    voiceProblemSub:
      "Record your symptoms or hold Wispr Flow. Your doctor can replay your exact voice before surgery or OPD and send back clear medicines & timings.",
    recordProblemBtn: "Record voice problem",
    stopProblemBtn: "Stop recording",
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
  const [attachments, setAttachments] = useState<PatientAttachment[]>(
    patientCase.attachments
  );
  const [uploadOpen, setUploadOpen] = useState(false);
  const [remindersSaved, setRemindersSaved] = useState(false);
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

  const approvedVisits = useMemo(
    () =>
      patientCase.visits.filter(
        (v) => v.status === "sent" || v.structured.doctorApproved
      ),
    [patientCase.visits]
  );
  const latestVisit = approvedVisits[0] || null;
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

  const handleSetMedicineReminders = () => {
    const customSlots: {
      label: string;
      hour24: number;
      minute: number;
      medicines: string[];
    }[] = [];

    if (summary) {
      for (const m of summary.medicineGuide) {
        if (!m.reminderTimes) continue;
        const tokens = m.reminderTimes.split(/[,;/]+/);
        for (const tok of tokens) {
          const match = tok.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/i);
          if (!match) continue;
          let hour24 = Number(match[1]);
          const minute = match[2] ? Number(match[2]) : 0;
          const meridiem = match[3].toLowerCase();
          if (meridiem === "pm" && hour24 < 12) hour24 += 12;
          if (meridiem === "am" && hour24 === 12) hour24 = 0;

          const existing = customSlots.find(
            (s) => s.hour24 === hour24 && s.minute === minute
          );
          const entry = `${m.name} (${m.dose}) · ${m.relationText}`;
          if (existing) {
            existing.medicines.push(entry);
          } else {
            customSlots.push({
              label: `Custom ${tok.trim()}`,
              hour24,
              minute,
              medicines: [entry],
            });
          }
        }
      }
    }

    downloadMedicineRemindersIcs({
      patientName: patientCase.name,
      doctorName: patientCase.doctorName,
      slots: [
        {
          label: "Morning",
          hour24: 8,
          minute: 0,
          medicines: groupedMedicines.morning
            .filter((m) => !m.reminderTimes)
            .map((m) => `${m.name} (${m.dose}) · ${m.relationText}`),
        },
        {
          label: "Afternoon",
          hour24: 13,
          minute: 30,
          medicines: groupedMedicines.afternoon
            .filter((m) => !m.reminderTimes)
            .map((m) => `${m.name} (${m.dose}) · ${m.relationText}`),
        },
        {
          label: "Night",
          hour24: 21,
          minute: 0,
          medicines: groupedMedicines.night
            .filter((m) => !m.reminderTimes)
            .map((m) => `${m.name} (${m.dose}) · ${m.relationText}`),
        },
        ...customSlots,
      ],
    });
    setRemindersSaved(true);
    setTimeout(() => setRemindersSaved(false), 5000);
  };

  const handlePatientUploadReport = async (att: PatientAttachment) => {
    const res = await fetch(`/api/share/${patientCase.shareToken}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "upload_report",
        attachment: att,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Upload failed");
    if (data.patientCase?.attachments) {
      setAttachments(data.patientCase.attachments);
    } else {
      setAttachments((prev) => [att, ...prev]);
    }
    if (data.patientCase?.messages) {
      setMessages(data.patientCase.messages);
    }
  };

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
          let audioBase64 = "";
          let audioMime = "audio/wav";
          let audioUrl = "";

          try {
            audioBase64 = await blobTo16kHzWavBase64(blob);
            audioUrl = `data:audio/wav;base64,${audioBase64}`;
          } catch {
            audioMime = blob.type || "audio/webm";
            audioUrl = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result));
              reader.onerror = () => reject(new Error("Audio read failed"));
              reader.readAsDataURL(blob);
            });
            audioBase64 = audioUrl.split(",")[1] || "";
          }
          setRecordedAudioUrl(audioUrl);
          setRecordedDuration(durationRef.current || 1);

          const res = await fetch("/api/transcribe", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              audioBase64,
              mimeType: audioMime,
              patientName: patientCase.name,
              existingText: problemText,
              shareToken: patientCase.shareToken,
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
      setVoiceError("Allow microphone permission to record.");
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
    <div
      lang={language}
      className="min-h-screen bg-[#F8FAFC] dark:bg-[#090E17] text-[#0F172A] dark:text-slate-50 pb-16"
    >
      {/* Top Bar */}
      <header className="no-print sticky top-0 z-20 bg-white/95 dark:bg-[#101827]/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 px-4 py-3">
        <div className="max-w-3xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#0052CC] text-white flex items-center justify-center">
              <Stethoscope className="w-[18px] h-[18px]" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900 dark:text-slate-50 leading-tight">
                OkDoc · {patientCase.clinicName}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {patientCase.doctorName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-900 p-1">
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
                  className={`btn-tactile min-h-11 px-3 rounded-lg text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC] ${
                    language === code
                      ? "bg-[#0052CC] text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100"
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

      <main className="max-w-3xl mx-auto px-4 pt-6 space-y-6">
        {/* Hero Card */}
        <section className="rounded-2xl bg-gradient-to-br from-[#0052CC] to-[#0041A8] text-white p-6 shadow-float space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-wider text-blue-100 font-semibold">
                {t.careSummaryLabel}
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.02em] leading-tight mt-1 text-balance">
                {patientCase.name}, {patientCase.age}Y
              </h1>
            </div>

            <div className="no-print flex items-center gap-2">
              {summary && (
                <button
                  type="button"
                  onClick={handleListen}
                  className="btn-tactile min-h-12 px-4 rounded-xl bg-white text-[#0052CC] font-bold text-sm inline-flex items-center gap-2 shadow-xs hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0052CC]"
                >
                  {speaking ? (
                    <span key="stop-lbl" className="animate-state-swap inline-flex items-center gap-1.5">
                      <VolumeX className="w-5 h-5 animate-icon-swap" /> {t.stopListening}
                    </span>
                  ) : (
                    <span key="listen-lbl" className="animate-state-swap inline-flex items-center gap-1.5">
                      <Volume2 className="w-5 h-5" /> {t.listen}
                    </span>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => window.print()}
                aria-label={t.printSheet}
                className="btn-tactile min-h-12 px-3.5 rounded-xl bg-white/15 hover:bg-white/25 ring-1 ring-white/20 text-white text-sm font-semibold inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <Printer className="w-4 h-4" />
                <span className="hidden sm:inline">{t.printSheet}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl bg-white/12 ring-1 ring-white/20 backdrop-blur-xs p-3.5">
              <p className="text-[11px] font-semibold text-blue-100 uppercase tracking-wider">
                {t.nextFollowUp}
              </p>
              <p className="text-base sm:text-lg font-bold mt-1 leading-snug">
                {nextVisitText}
              </p>
            </div>
            <div className="rounded-xl bg-white/12 ring-1 ring-white/20 backdrop-blur-xs p-3.5">
              <p className="text-[11px] font-semibold text-blue-100 uppercase tracking-wider">
                {t.doctorTimings}
              </p>
              <p className="text-sm sm:text-base font-medium mt-1 text-blue-50 leading-snug">
                {timingsText}
              </p>
            </div>
          </div>

          <div className="no-print grid grid-cols-1 sm:grid-cols-2 sm:inline-flex gap-2.5">
            <a
              href={`tel:${patientCase.phone.replace(/\s+/g, "")}`}
              className="btn-tactile min-h-12 px-4 rounded-xl bg-white text-[#0041A8] hover:bg-blue-50 text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0052CC]"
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
              className="btn-tactile min-h-12 px-4 rounded-xl bg-white/15 hover:bg-white/25 ring-1 ring-white/20 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <CalendarPlus className="w-4 h-4" /> {t.addCalendar}
            </button>
          </div>
        </section>

        {!summary ? (
          <div className="tile-card rounded-2xl p-6 text-center text-base text-slate-600 dark:text-slate-300">
            {t.noVisitYet}
          </div>
        ) : (
          <>
            {/* Plain-language Summary */}
            <section className="tile-card rounded-2xl p-5 sm:p-6 space-y-2">
              <p className="text-lg font-bold text-slate-900 dark:text-slate-50">
                {summary.greeting}
              </p>
              <p className="text-base sm:text-lg leading-[1.6] text-slate-700 dark:text-slate-200 text-pretty max-w-[65ch]">
                {summary.summaryText}
              </p>
            </section>

            {/* Medicine Schedule Grouped Morning / Afternoon / Night */}
            <section className="tile-card rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-50">
                  {t.medicineSchedule}
                </h2>
                <button
                  type="button"
                  onClick={handleSetMedicineReminders}
                  className="no-print btn-tactile min-h-10 px-3.5 rounded-xl bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-950 text-[#0041A8] dark:text-blue-300 ring-1 ring-blue-200/80 dark:ring-blue-800/50 text-xs font-bold inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
                >
                  <Bell className="w-3.5 h-3.5" />
                  <span>
                    {remindersSaved
                      ? "Reminders added to calendar!"
                      : "Set Medicine Reminders"}
                  </span>
                </button>
              </div>

              <div className="space-y-4">
                {(
                  [
                    {
                      key: "morning",
                      title: t.morning,
                      defaultTime: "8:00 AM",
                      items: groupedMedicines.morning,
                      icon: <Sun className="w-4 h-4 text-amber-600" />,
                      iconBg: "bg-white dark:bg-amber-950/80 ring-1 ring-amber-200/80 dark:ring-amber-800/60",
                      bg: "bg-amber-50/75 dark:bg-amber-950/20 ring-1 ring-amber-200/80 dark:ring-amber-800/50",
                    },
                    {
                      key: "afternoon",
                      title: t.afternoon,
                      defaultTime: "1:30 PM",
                      items: groupedMedicines.afternoon,
                      icon: <CloudSun className="w-4 h-4 text-orange-600" />,
                      iconBg: "bg-white dark:bg-orange-950/80 ring-1 ring-orange-200/80 dark:ring-orange-800/60",
                      bg: "bg-orange-50/60 dark:bg-orange-950/20 ring-1 ring-orange-200/80 dark:ring-orange-800/50",
                    },
                    {
                      key: "night",
                      title: t.night,
                      defaultTime: "9:00 PM",
                      items: groupedMedicines.night,
                      icon: <Moon className="w-4 h-4 text-[#0052CC] dark:text-blue-400" />,
                      iconBg: "bg-white dark:bg-blue-950/80 ring-1 ring-blue-200/80 dark:ring-blue-800/60",
                      bg: "bg-blue-50/75 dark:bg-blue-950/20 ring-1 ring-blue-200/80 dark:ring-blue-800/50",
                    },
                    {
                      key: "sos",
                      title: t.asNeeded,
                      defaultTime: "When needed",
                      items: groupedMedicines.sos,
                      icon: <Stethoscope className="w-4 h-4 text-[#0052CC] dark:text-blue-400" />,
                      iconBg: "bg-white dark:bg-slate-800 ring-1 ring-slate-200 dark:ring-slate-700",
                      bg: "bg-slate-50 dark:bg-slate-900/50 ring-1 ring-slate-200 dark:ring-slate-800",
                    },
                  ] as const
                )
                  .filter((grp) => grp.items.length > 0)
                  .map((grp) => (
                    <div
                      key={grp.key}
                      className={`rounded-2xl p-4 space-y-3 ${grp.bg}`}
                    >
                      <div className="flex items-center justify-between gap-2 font-bold text-base text-slate-900 dark:text-slate-50">
                        <div className="flex items-center gap-2.5">
                          <span className={`h-8 w-8 rounded-xl inline-flex items-center justify-center shadow-xs ${grp.iconBg}`}>
                            {grp.icon}
                          </span>
                          <span>{grp.title}</span>
                        </div>
                        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                          {grp.defaultTime}
                        </span>
                      </div>
                      <div className="space-y-2.5">
                        {grp.items.map((m, idx) => (
                          <div
                            key={idx}
                            className="tile-card rounded-xl p-3.5 sm:p-4"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-base font-bold text-slate-900 dark:text-slate-50">
                                {m.name}
                              </span>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {m.reminderTimes && (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 ring-1 ring-amber-200/80 tabular-nums">
                                    <Bell className="w-3 h-3" /> {m.reminderTimes}
                                  </span>
                                )}
                                <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-950/60 text-[#0041A8] dark:text-blue-300 ring-1 ring-blue-200/70 dark:ring-blue-800/50 tabular-nums">
                                  {m.dose} · {m.durationText}
                                </span>
                              </div>
                            </div>
                            <p className="text-sm font-medium text-slate-600 dark:text-slate-300 mt-1.5">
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
              <section className="tile-card rounded-2xl p-5 sm:p-6 space-y-3">
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-50">
                  {t.careSteps}
                </h2>
                <ul className="space-y-2.5 text-base leading-[1.6] text-slate-700 dark:text-slate-200 max-w-[65ch]">
                  {summary.careInstructions.map((step, idx) => (
                    <li key={idx} className="flex items-start gap-3">
                      <span className="mt-2 h-2 w-2 rounded-full bg-[#0052CC] dark:bg-blue-400 shrink-0" />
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

        {/* My Records & Test Tracker */}
        <section className="tile-card rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-50">
              {t.myRecords}
            </h2>
            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="no-print btn-tactile min-h-10 px-3.5 rounded-xl bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-950 text-[#0041A8] dark:text-blue-300 ring-1 ring-blue-200/80 dark:ring-blue-800/50 text-xs font-bold inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Upload Completed Test Report</span>
            </button>
          </div>

          {latestVisit && latestVisit.structured.testsOrdered.length > 0 && (
            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#0052CC] dark:text-blue-400 flex items-center gap-1.5">
                <FlaskConical className="w-3.5 h-3.5" />
                Tests recommended by doctor
              </p>
              <div className="space-y-2">
                {latestVisit.structured.testsOrdered.map((testName, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl bg-[#F4F8FF] dark:bg-blue-950/35 ring-1 ring-blue-200/70 dark:ring-blue-800/50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
                  >
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {testName}
                    </span>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white dark:bg-slate-900 text-[#0052CC] dark:text-blue-300 ring-1 ring-blue-200/80 dark:ring-blue-800/50">
                      Recommended by Doctor
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {attachments.length > 0 && (
            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                {t.reportsPhotos}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {attachments.map((att) => (
                  <button
                    key={att.id}
                    type="button"
                    onClick={() => setPreviewAttachment(att)}
                    className="group tile-card tile-interactive min-h-16 text-left rounded-xl p-3.5 flex items-center gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
                  >
                    {att.kind === "wound_photo" ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={att.dataUrl}
                        alt={att.title}
                        className="h-11 w-11 rounded-xl object-cover ring-1 ring-[oklch(0_0_0_/_0.1)] dark:ring-[oklch(1_0_0_/_0.1)] shrink-0"
                      />
                    ) : (
                      <span className="h-11 w-11 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#0052CC] dark:text-blue-400 ring-1 ring-blue-200/60 dark:ring-blue-800/40 flex items-center justify-center shrink-0">
                        <FileText className="w-5 h-5" />
                      </span>
                    )}
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {att.title}
                        </p>
                        {att.testStatus === "completed" && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                            Test Done
                          </span>
                        )}
                        {att.testCategory && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-[#0052CC] dark:text-blue-300">
                            {TEST_CATEGORY_META[att.testCategory].short}
                          </span>
                        )}
                      </div>
                      <p
                        suppressHydrationWarning
                        className="text-xs text-slate-500 truncate"
                      >
                        {att.summaryTag || formatTimestamp(att.uploadedAt)}
                      </p>
                      {att.aiInsights && (
                        <p className="text-[11px] text-[#0041A8] dark:text-blue-300 line-clamp-1 font-medium">
                          {att.aiInsights}
                        </p>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {approvedVisits.length > 0 && (
            <div className="space-y-2.5 pt-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                {t.pastNotes}
              </p>
              <div className="space-y-2.5">
                {approvedVisits.map((v) => {
                  const meta = VISIT_STATUS_META[v.status];
                  const localized =
                    v.structured.summaries[language] ||
                    v.structured.summaries.en;
                  return (
                    <details
                      key={v.id}
                      className="rounded-xl bg-[#F8FAFC] dark:bg-slate-900/70 ring-1 ring-slate-900/6 dark:ring-white/8 p-3.5 group"
                    >
                      <summary className="list-none cursor-pointer space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-slate-900 dark:text-slate-50">
                            {v.structured.diagnosis}
                          </span>
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0 whitespace-nowrap ${meta.className}`}
                          >
                            {meta.label}
                          </span>
                        </div>
                        <p
                          suppressHydrationWarning
                          className="text-xs text-slate-500 tabular-nums"
                        >
                          {formatTimestamp(v.updatedAt)} · Tap for details
                        </p>
                      </summary>
                      {localized && (
                        <div className="mt-3 pt-3 border-t border-slate-200/70 dark:border-slate-800 space-y-2 text-sm text-slate-700 dark:text-slate-300">
                          <p className="leading-relaxed">{localized.summaryText}</p>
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
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Your voice &amp; text updates ({messages.length})
              </p>
              <div className="space-y-2.5">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-xl bg-[#F8FAFC] dark:bg-slate-900/60 ring-1 ring-slate-900/6 dark:ring-white/8 p-3.5 space-y-2"
                  >
                    {m.audioDataUrl && (
                      <audio
                        controls
                        preload="metadata"
                        src={m.audioDataUrl}
                        className="w-full h-10"
                      />
                    )}
                    <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                      {m.text}
                    </p>
                    <p
                      suppressHydrationWarning
                      className="text-xs text-slate-500 tabular-nums"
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
        <section className="no-print tile-card rounded-2xl p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-50">
              {t.voiceProblemTitle}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 leading-relaxed text-pretty max-w-[65ch]">
              {t.voiceProblemSub}
            </p>
          </div>

          <form onSubmit={handleSendProblem} className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={isTranscribing}
                onClick={toggleRecordProblem}
                className={`btn-tactile min-h-12 px-4 rounded-xl text-sm font-semibold inline-flex items-center gap-2 ${
                  isRecording
                    ? "bg-[#DC2626] hover:bg-red-700 text-white animate-pulse"
                    : "bg-blue-50 dark:bg-blue-950/60 text-[#0041A8] dark:text-blue-300 ring-1 ring-blue-200 dark:ring-blue-800 hover:bg-blue-100"
                }`}
              >
                {isRecording ? (
                  <>
                    <MicOff className="w-4 h-4" />
                    <span className="tabular-nums">
                      {t.stopProblemBtn} (0:{String(recordedDuration).padStart(2, "0")})
                    </span>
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
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3.5 text-base leading-relaxed text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
            />

            {voiceError && (
              <p role="alert" className="text-sm font-medium text-[#DC2626]">
                {voiceError}
              </p>
            )}
            {sentAck && (
              <div
                role="status"
                className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 ring-1 ring-emerald-300 dark:ring-emerald-800 p-3 flex items-center gap-2 text-sm font-semibold text-emerald-800 dark:text-emerald-300"
              >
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
              className="btn-tactile min-h-12 w-full sm:w-auto px-6 rounded-xl bg-[#0052CC] hover:bg-[#0041A8] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-card disabled:bg-slate-200/80 disabled:text-slate-400 disabled:shadow-none dark:disabled:bg-slate-800 dark:disabled:text-slate-500 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC] focus-visible:ring-offset-2"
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
      <UploadAttachmentModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onUpload={handlePatientUploadReport}
        uploadedBy="patient"
        patientName={patientCase.name}
        shareToken={patientCase.shareToken}
      />
    </div>
  );
}
