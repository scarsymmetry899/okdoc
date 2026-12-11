"use client";

import { Mic } from "lucide-react";
import { useRef, useState } from "react";
import { blobTo16kHzWavBase64 } from "@/lib/audio-recorder";

type HoldPhase = "idle" | "arming" | "recording" | "cancel" | "transcribing" | "denied" | "error";

const CANCEL_DRAG_PX = 72;

export function HoldToReplyButton({
  patientName,
  disabled,
  onCommitted,
}: {
  patientName: string;
  disabled?: boolean;
  onCommitted: (payload: {
    text: string;
    audioDataUrl?: string;
    durationSec: number;
    engine: string;
  }) => Promise<void>;
}) {
  const [phase, setPhase] = useState<HoldPhase>("idle");
  const [seconds, setSeconds] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const sessionRef = useRef({
    active: false,
    cancel: false,
    startedAt: 0,
  });
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const originY = useRef(0);
  const secondsRef = useRef(0);

  const stopTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const resetIdle = (note: string | null) => {
    stopTimer();
    setSeconds(0);
    setPhase("idle");
    setMessage(note);
  };

  const begin = async (event: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (typeof event.button === "number" && event.button !== 0) return;
    event.preventDefault();
    setMessage(null);
    originY.current = event.clientY;
    sessionRef.current = { active: true, cancel: false, startedAt: 0 };
    secondsRef.current = 0;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Some browsers reject capture before the pointer is active. Touch still ends via pointerup.
    }

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      sessionRef.current.active = false;
      setPhase("error");
      setMessage(
        "This browser has no microphone. Type the reply in the box below."
      );
      return;
    }

    setPhase("arming");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!sessionRef.current.active || sessionRef.current.cancel) {
        stream.getTracks().forEach((track) => track.stop());
        resetIdle(sessionRef.current.cancel ? "Recording cancelled." : null);
        return;
      }

      chunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        const cancelled = sessionRef.current.cancel;
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        if (cancelled) {
          resetIdle("Recording cancelled.");
          return;
        }
        void finish(blob);
      };
      recorderRef.current = recorder;
      recorder.start(200);
      setSeconds(0);
      setPhase("recording");
      timerRef.current = setInterval(() => {
        secondsRef.current += 1;
        setSeconds(secondsRef.current);
      }, 1000);
    } catch (err) {
      sessionRef.current.active = false;
      const name = err instanceof DOMException ? err.name : "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        setPhase("denied");
        setMessage(
          "Microphone permission denied. Allow the microphone for this site in Safari or Chrome, then hold Reply again. You can still type the note below."
        );
        return;
      }
      setPhase("error");
      setMessage(
        "Microphone is unavailable. Allow access, or type the reply below."
      );
    }
  };

  const finish = async (blob: Blob) => {
    stopTimer();
    const durationSec = Math.max(1, secondsRef.current);
    if (blob.size < 400) {
      resetIdle("Recording was too short. Hold Reply and speak, then release.");
      return;
    }
    setPhase("transcribing");
    setMessage("Transcribing voice reply…");
    try {
      let audioBase64 = "";
      let mimeType = "audio/wav";
      let audioDataUrl: string | undefined;
      try {
        audioBase64 = await blobTo16kHzWavBase64(blob);
        if (audioBase64.length < 1_500_000) {
          audioDataUrl = `data:audio/wav;base64,${audioBase64}`;
        }
      } catch {
        mimeType = blob.type || "audio/webm";
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error("Audio read failed"));
          reader.readAsDataURL(blob);
        });
        audioBase64 = dataUrl.split(",")[1] || "";
        if (dataUrl.length < 1_500_000) audioDataUrl = dataUrl;
      }

      const requestTranscription = () =>
        fetch("/api/transcribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            audioBase64,
            mimeType,
            patientName,
          }),
        });
      let res = await requestTranscription();
      if (res.status === 503 || res.status === 429) {
        setMessage("AI busy, retrying");
        await new Promise((resolve) =>
          setTimeout(resolve, 900 + Math.floor(Math.random() * 600))
        );
        res = await requestTranscription();
      }
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          res.status === 503 || res.status === 429
            ? "AI busy, retrying"
            : data.error || "Transcription failed"
        );
      }
      const text = String(data.text || "").trim();
      if (!text) {
        resetIdle(
          "No speech detected. Hold Reply and speak, or type the note below."
        );
        return;
      }
      await onCommitted({
        text,
        audioDataUrl,
        durationSec,
        engine: String(data.engine || "audio"),
      });
      resetIdle("Voice reply saved on this case.");
    } catch (err) {
      setPhase("error");
      setMessage(
        err instanceof Error
          ? err.message
          : "Could not transcribe that voice reply."
      );
    }
  };

  const endHold = (cancel: boolean) => {
    if (!sessionRef.current.active && phase !== "recording" && phase !== "arming") {
      return;
    }
    sessionRef.current.cancel = cancel || phase === "cancel";
    sessionRef.current.active = false;
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
      return;
    }
    if (sessionRef.current.cancel) {
      resetIdle("Recording cancelled.");
    }
  };

  const onMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (phase !== "recording" && phase !== "arming" && phase !== "cancel") return;
    if (originY.current - event.clientY > CANCEL_DRAG_PX) {
      setPhase("cancel");
    } else if (phase === "cancel") {
      setPhase("recording");
    }
  };

  const recording = phase === "recording" || phase === "cancel" || phase === "arming";
  const label =
    phase === "cancel"
      ? "Release to cancel"
      : phase === "recording" || phase === "arming"
        ? "Recording… release to save"
        : phase === "transcribing"
          ? "Transcribing…"
          : "Hold to reply";

  return (
    <div className="space-y-2">
      <button
        type="button"
        aria-label="Hold to reply"
        aria-pressed={recording}
        disabled={disabled || phase === "transcribing"}
        onPointerDown={begin}
        onPointerUp={() => endHold(false)}
        onPointerCancel={() => endHold(true)}
        onPointerMove={onMove}
        onContextMenu={(event) => event.preventDefault()}
        className={`btn-tactile min-h-14 w-full rounded-2xl text-sm font-semibold inline-flex items-center justify-center gap-2 select-none touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626] disabled:opacity-60 ${
          phase === "cancel"
            ? "bg-slate-800 text-white"
            : recording
              ? "bg-[#DC2626] text-white shadow-[0_8px_24px_-8px_rgba(220,38,38,0.7)]"
              : "bg-[#0052CC] hover:bg-[#0041A8] text-white"
        }`}
        style={{
          WebkitUserSelect: "none",
          WebkitTouchCallout: "none",
          touchAction: "none",
        }}
      >
        <Mic className={`w-4 h-4 ${recording ? "animate-pulse" : ""}`} />
        <span>{label}</span>
        {phase === "recording" && (
          <span className="tabular-nums">0:{String(seconds).padStart(2, "0")}</span>
        )}
      </button>

      {recording && (
        <div
          role="status"
          aria-live="assertive"
          className={`rounded-2xl px-4 py-3 text-sm font-semibold ${
            phase === "cancel"
              ? "bg-slate-900 text-white"
              : "bg-red-50 text-[#991B1B] ring-2 ring-[#DC2626] dark:bg-red-950/60 dark:text-red-100"
          }`}
        >
          {phase === "cancel"
            ? "Release to cancel this voice reply."
            : `Recording voice reply for ${patientName}. Release to save. Slide up to cancel.`}
        </div>
      )}

      {message && (
        <p
          role="alert"
          className={`text-xs font-medium ${
            phase === "denied" || phase === "error"
              ? "text-[#DC2626]"
              : "text-slate-600 dark:text-slate-300"
          }`}
        >
          {message}
        </p>
      )}
    </div>
  );
}
