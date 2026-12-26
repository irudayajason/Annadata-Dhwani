/**
 * Phone.tsx — Browser phone simulator component
 *
 * Implements the full C6 WebSocket protocol:
 *
 *   client → server: { t: "missed_call" }
 *   server → client: { t: "ring", call_id }
 *   client → server: { t: "answer", call_id }
 *   server → client: { t: "play", call_id, audio_url, max_digits, finish_on_key, timeout_s, state }
 *   client → server: { t: "digit", call_id, d, ts_ms, seq }
 *   client → server: { t: "timeout", call_id, seq }
 *   server → client: { t: "hangup", call_id }
 *   client → server: { t: "hangup", call_id }   (red key)
 *
 * Props:
 *   phone   — E.164 phone number for this simulator
 *   label   — Display label (e.g. "Ramesh, Keregodu")
 *
 * Testing switches (passed via props):
 *   injectBounce  — sends every digit twice, the second 30-60 ms later with a new seq
 * "Drop Call" on the phone closes the socket without sending hangup and reconnects after 2 s
 */

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Handset, Keypad } from "./Keypad";
import { playDtmf } from "./dtmf";
import { API_BASE, WS_BASE } from "../../lib/api";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
type PhoneState = "idle" | "ringing" | "in_call";

interface LogEntry {
  id: number;
  time: string;
  direction: "sent" | "received" | "info";
  json: string;
}

interface PlayMsg {
  t: "play";
  call_id: string;
  audio_url: string;
  max_digits: number;
  finish_on_key: string;
  timeout_s: number;
  state: string;
  record_s?: number;
}

interface PhoneProps {
  phone: string;
  label: string;
  injectBounce: boolean;
  tone: "brown" | "sage";
}

// Why the server did not call back (telephony/sim.py "info" messages)
const REFUSED: Record<string, string> = {
  DUPLICATE: "Already called a moment ago. Wait a few seconds and try again.",
  RATE_LIMITED: "Too many calls from this number. Try again in a few minutes.",
  BUDGET: "Today's call limit is reached.",
  BUSY: "This farmer is already on another call.",
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function timestamp(): string {
  return new Date().toLocaleTimeString("en-GB", { hour12: false });
}

function randBetween(a: number, b: number): number {
  return a + Math.random() * (b - a);
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------
let _logId = 0;

const motionOff = () =>
  localStorage.annaMotion === "off" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export const Phone: React.FC<PhoneProps> = ({
  phone,
  label,
  injectBounce,
  tone,
}) => {
  const [phoneState, setPhoneState] = useState<PhoneState>("idle");
  const [callId, setCallId] = useState<string | null>(null);
  const [ivrState, setIvrState] = useState<string>("");
  const [log, setLog] = useState<LogEntry[]>([]);
  const [callSeconds, setCallSeconds] = useState(0);
  const [connectionState, setConnectionState] = useState<"connecting" | "connected" | "disconnected">("connecting");
  const [pendingMissedCall, setPendingMissedCall] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [recording, setRecording] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const seqRef = useRef<number>(0);
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const currentPlayRef = useRef<PlayMsg | null>(null);
  const pendingMissedCallRef = useRef(false);
  const missedCallRequestedRef = useRef(false);
  const timeoutTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const callTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const logRef = useRef<HTMLDivElement | null>(null);
  const unmountedRef = useRef(false);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const waveRef = useRef<HTMLDivElement | null>(null);
  const tiltRef = useRef<HTMLDivElement | null>(null);

  // Keep mutable copies for closures
  const injectBounceRef = useRef(injectBounce);
  useEffect(() => { injectBounceRef.current = injectBounce; }, [injectBounce]);

  // ---------------------------------------------------------------------------
  // Logging
  // ---------------------------------------------------------------------------
  const addLog = useCallback((direction: LogEntry["direction"], data: unknown) => {
    const entry: LogEntry = {
      id: _logId++,
      time: timestamp(),
      direction,
      json: typeof data === "string" ? data : JSON.stringify(data),
    };
    setLog((prev) => [...prev.slice(-199), entry]); // keep last 200
  }, []);

  // Auto-scroll log
  useEffect(() => {
    if (logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [log]);

  // ---------------------------------------------------------------------------
  // WebSocket management
  // ---------------------------------------------------------------------------
  const connectWs = useCallback(() => {
    if (wsRef.current && wsRef.current.readyState < 2) return; // already open/connecting

    const url = `${WS_BASE}/tel/sim/ws?phone=${encodeURIComponent(phone)}`;
    addLog("info", `Connecting: ${url}`);
    const ws = new WebSocket(url);
    wsRef.current = ws;

    ws.onopen = () => {
      if (wsRef.current === ws) setConnectionState("connected");
      addLog("info", "WebSocket connected");
      if (pendingMissedCallRef.current) {
        pendingMissedCallRef.current = false;
        const message = { t: "missed_call" };
        addLog("sent", message);
        ws.send(JSON.stringify(message));
      }
    };

    ws.onmessage = (ev) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(ev.data as string);
      } catch {
        addLog("received", ev.data as string);
        return;
      }
      addLog("received", msg);
      handleServerMessage(msg);
    };

    ws.onclose = (ev) => {
      if (wsRef.current === ws) {
        wsRef.current = null;
        pendingMissedCallRef.current = false;
        missedCallRequestedRef.current = false;
        setPendingMissedCall(false);
        setConnectionState("disconnected");
        stopAudio();
        currentPlayRef.current = null;
        setPhoneState("idle");
        setCallId(null);
        setIvrState("");
        stopCallTimer();
        // A phone that lost its line cannot ring, so take it back unless the server refused it (1008).
        if (!unmountedRef.current && ev.code !== 1008) {
          if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
          reconnectTimerRef.current = setTimeout(() => { setConnectionState("connecting"); connectWs(); }, 3000);
        }
      }
      addLog("info", `WebSocket closed (code ${ev.code})`);
    };

    ws.onerror = () => {
      if (wsRef.current === ws) setConnectionState("disconnected");
      addLog("info", "WebSocket error");
    };
  }, [phone, addLog]); // eslint-disable-line

  const sendWs = useCallback((msg: Record<string, unknown>) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      addLog("sent", msg.t === "recording" ? { ...msg, data: "(audio)" } : msg);
      wsRef.current.send(JSON.stringify(msg));
    } else {
      addLog("info", "Message not sent: WebSocket is not connected");
    }
  }, [addLog]);

  // ---------------------------------------------------------------------------
  // Audio playback
  // ---------------------------------------------------------------------------
  const stopAudio = useCallback(() => {
    if (audioSourceRef.current) {
      audioSourceRef.current.onended = null;
      audioSourceRef.current.stop();
      audioSourceRef.current.disconnect();
      audioSourceRef.current = null;
    }
    if (timeoutTimerRef.current) {
      clearTimeout(timeoutTimerRef.current);
      timeoutTimerRef.current = null;
    }
  }, []);

  /** "Say the name of your crop": record from the computer's microphone. Without one, stay silent like a real caller. */
  const record = useCallback(async (msg: PlayMsg) => {
    const current = () => currentPlayRef.current === msg;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => chunks.push(e.data);
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (!current()) return;                       // hung up or pressed a key meanwhile
        const reader = new FileReader();
        reader.onload = () => sendWs({ t: "recording", call_id: msg.call_id, data: String(reader.result).split(",")[1] ?? "" });
        reader.readAsDataURL(new Blob(chunks, { type: recorder.mimeType }));
      };
      addLog("info", `Recording for ${msg.record_s} seconds: say the crop name`);
      recorder.start();
      setRecording(true);
      setTimeout(() => { setRecording(false); recorder.stop(); }, (msg.record_s ?? 3) * 1000);
    } catch {
      addLog("info", "No microphone: nothing recorded");
      if (current()) sendWs({ t: "timeout", call_id: msg.call_id, seq: ++seqRef.current });
    }
  }, [sendWs, addLog]);

  const playAudio = useCallback((msg: PlayMsg) => {
      stopAudio();
      currentPlayRef.current = msg;
      setIvrState(msg.state);
      setTyped("");

      const context = audioContextRef.current;
      if (!context || context.state !== "running") {
        setAudioError("Sound is locked by the browser. Enable sound, then replay this prompt.");
        return;
      }

      void (async () => {
        try {
          const response = await fetch(new URL(msg.audio_url, API_BASE));
          if (!response.ok) throw new Error(`Audio request failed (${response.status}).`);
          const buffer = await context.decodeAudioData(await response.arrayBuffer());
          if (currentPlayRef.current !== msg || context.state !== "running") return;

          const source = context.createBufferSource();
          source.buffer = buffer;
          const analyser = analyserRef.current ?? context.createAnalyser();
          analyser.fftSize = 64;
          analyser.smoothingTimeConstant = 0.72;
          if (!analyserRef.current) analyser.connect(context.destination);
          analyserRef.current = analyser;
          source.connect(analyser);
          audioSourceRef.current = source;
          source.onended = () => {
            if (audioSourceRef.current === source) audioSourceRef.current = null;
            if (msg.record_s) { void record(msg); return; }
            if (msg.timeout_s <= 0 || msg.max_digits <= 0) return;
            const seq = ++seqRef.current;
            timeoutTimerRef.current = setTimeout(() => {
              addLog("info", `Timeout fired (state=${msg.state}, seq=${seq})`);
              sendWs({ t: "timeout", call_id: msg.call_id, seq });
            }, msg.timeout_s * 1000);
          };
          setAudioError(null);
          source.start();
        } catch (error) {
          const reason = error instanceof Error ? error.message : "Unknown audio playback error.";
          setAudioError(reason);
          addLog("info", `Audio playback failed: ${reason}`);
        }
      })();
    }, [stopAudio, sendWs, addLog, record]);

  const enableSound = useCallback(async () => {
    try {
      const context = audioContextRef.current ?? new AudioContext();
      audioContextRef.current = context;
      await context.resume();
      if (context.state !== "running") throw new Error("The browser did not enable audio playback.");
      setSoundEnabled(true);
      setAudioError(null);
      if (currentPlayRef.current) playAudio(currentPlayRef.current);
    } catch (error) {
      const reason = error instanceof Error ? error.message : "Audio could not be enabled.";
      setAudioError(reason);
    }
  }, [playAudio]);

  /**
   * WebSocket protocol — Contract C6 + server extensions:
   *
   *   Known server→client types:
   *     "ring"   – incoming call
   *     "play"   – play audio + collect digits
   *     "hangup" – call ended by server
   *
   *   Extended server→client types (must not crash the simulator):
   *     "info"   – informational, e.g. { t:"info", reason:"DUPLICATE|RATE_LIMITED|BUSY|BUDGET" }
   *
   *   Any other unknown type is shown in the log panel and otherwise ignored.
   */
  const handleServerMessage = useCallback(
    (msg: Record<string, unknown>) => {
      const t = msg.t as string;

      if (t === "ring") {
        missedCallRequestedRef.current = false;
        pendingMissedCallRef.current = false;
        setPendingMissedCall(false);
        setNotice(null);
        setPhoneState("ringing");
        setCallId(msg.call_id as string);

      } else if (t === "play") {
        setPhoneState("in_call");
        playAudio(msg as unknown as PlayMsg);

      } else if (t === "hangup") {
        stopAudio();
        currentPlayRef.current = null;
        setAudioError(null);
        setPhoneState("idle");
        setCallId(null);
        setIvrState("");
        stopCallTimer();

      } else if (t === "info") {
        // The server will not call back: free the call button and say why.
        missedCallRequestedRef.current = false;
        setPendingMissedCall(false);
        setNotice(REFUSED[String(msg.reason)] ?? "The call was not answered. Try again.");
      }
      // Any other type is only logged (ws.onmessage already did).
    },
    [playAudio, stopAudio] // eslint-disable-line
  );

  // ---------------------------------------------------------------------------
  // Call timer
  // ---------------------------------------------------------------------------
  const startCallTimer = useCallback(() => {
    setCallSeconds(0);
    if (callTimerRef.current) clearInterval(callTimerRef.current);
    callTimerRef.current = setInterval(() => setCallSeconds((s) => s + 1), 1000);
  }, []);

  const stopCallTimer = useCallback(() => {
    if (callTimerRef.current) {
      clearInterval(callTimerRef.current);
      callTimerRef.current = null;
    }
    setCallSeconds(0);
  }, []);

  // ---------------------------------------------------------------------------
  // User actions
  // ---------------------------------------------------------------------------
  const handleMissedCall = useCallback(() => {
    if (missedCallRequestedRef.current) return;
    missedCallRequestedRef.current = true;
    setPendingMissedCall(true);
    setNotice(null);
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      sendWs({ t: "missed_call" });
      return;
    }
    pendingMissedCallRef.current = true;
    setConnectionState("connecting");
    connectWs();
  }, [connectWs, sendWs]);

  const handleAnswer = useCallback(() => {
    if (!callId) return;
    if (!audioContextRef.current) void enableSound();       // answering is a click, so the browser allows sound now
    sendWs({ t: "answer", call_id: callId });
    setPhoneState("in_call");
    startCallTimer();
  }, [callId, sendWs, startCallTimer, enableSound]);

  const handleHangup = useCallback(() => {
    if (!callId) return;
    stopAudio();
    currentPlayRef.current = null;
    sendWs({ t: "hangup", call_id: callId });
    setPhoneState("idle");
    setCallId(null);
    setIvrState("");
    stopCallTimer();
  }, [callId, stopAudio, sendWs, stopCallTimer]);

  /**
   * "Drop call" testing switch:
   * Close the socket without sending hangup, then reconnect after 2 s.
   */
  const handleDropCall = useCallback(() => {
    stopAudio();
    currentPlayRef.current = null;
    addLog("info", "🔴 DROP CALL — closing socket without hangup");
    if (wsRef.current) {
      const ws = wsRef.current;
      wsRef.current = null;
      ws.close();
    }
    setConnectionState("connecting");
    setPhoneState("idle");
    setCallId(null);
    setIvrState("");
    stopCallTimer();

    // Reconnect after 2 s in idle state
    reconnectTimerRef.current = setTimeout(() => {
      addLog("info", "Reconnecting after drop...");
      connectWs();
    }, 2000);
  }, [stopAudio, addLog, stopCallTimer, connectWs]);

  /**
   * Digit keypress handler.
   * If injectBounce is on: send the digit twice, second 30-60 ms later.
   * Cancels the timeout timer on any key (C6: "cancel the timer on any key").
   */
  const handleKey = useCallback(
    (key: string) => {
      if (phoneState !== "in_call" || !callId) return;

      // Cancel pending timeout timer on any key
      if (timeoutTimerRef.current) {
        clearTimeout(timeoutTimerRef.current);
        timeoutTimerRef.current = null;
      }

      playDtmf(key);
      setTyped((prev) => (prev + key).slice(-8));
      if (currentPlayRef.current?.record_s) currentPlayRef.current = null;     // a key ends the recording step

      const seq1 = ++seqRef.current;
      const digit1 = { t: "digit", call_id: callId, d: key, ts_ms: Date.now(), seq: seq1 };
      sendWs(digit1);

      if (injectBounceRef.current) {
        const delay = randBetween(30, 60);
        setTimeout(() => {
          const seq2 = ++seqRef.current;
          const digit2 = { t: "digit", call_id: callId, d: key, ts_ms: Date.now(), seq: seq2 };
          addLog("info", `↯ BOUNCE: resending ${key} (seq=${seq2}, delay=${delay.toFixed(0)}ms)`);
          sendWs(digit2);
        }, delay);
      }
    },
    [phoneState, callId, sendWs, addLog]
  );

  // Green key: "give missed call" when idle, "answer" when ringing
  const handleGreen = useCallback(() => {
    if (phoneState === "idle") handleMissedCall();
    else if (phoneState === "ringing") handleAnswer();
  }, [phoneState, handleMissedCall, handleAnswer]);

  // Red key: hangup if in call, cancel ring if ringing
  const handleRed = useCallback(() => {
    if (phoneState === "in_call") handleHangup();
    else if (phoneState === "ringing") {
      missedCallRequestedRef.current = false;
      setPendingMissedCall(false);
      if (callId) sendWs({ t: "hangup", call_id: callId });   // or the server keeps the line busy and ignores the next call
      setPhoneState("idle");
      setCallId(null);
    }
  }, [phoneState, handleHangup, callId, sendWs]);

  // ---------------------------------------------------------------------------
  // Cleanup on unmount
  // ---------------------------------------------------------------------------
  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      stopAudio();
      stopCallTimer();
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      wsRef.current?.close();
      if (audioContextRef.current && audioContextRef.current.state !== "closed") {
        void audioContextRef.current.close();
      }
      audioContextRef.current = null;
      analyserRef.current = null;
    };
  }, []); // eslint-disable-line

  // ---------------------------------------------------------------------------
  // Connect on mount
  // ---------------------------------------------------------------------------
  useEffect(() => {
    connectWs();
  }, [phone]); // eslint-disable-line

  // ---------------------------------------------------------------------------
  // Motion: the voice moves the bars, the pointer tilts the phone
  // ---------------------------------------------------------------------------
  useEffect(() => {
    if (phoneState !== "in_call") return;
    let frame = 0;
    const levels = new Uint8Array(32);
    const draw = () => {
      frame = requestAnimationFrame(draw);
      const bars = waveRef.current?.children;
      if (!bars || motionOff()) return;
      const analyser = analyserRef.current;
      if (analyser && audioSourceRef.current) analyser.getByteFrequencyData(levels);
      else levels.fill(0);
      const mid = (bars.length - 1) / 2;
      for (let i = 0; i < bars.length; i++) {
        const level = levels[1 + Math.round(Math.abs(i - mid))] / 255;      // loudest in the middle
        (bars[i] as HTMLElement).style.transform = `scaleY(${(0.1 + level * 0.9).toFixed(3)})`;
      }
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [phoneState]);

  const tilt = (e: React.PointerEvent) => {
    const el = tiltRef.current;
    if (!el || e.pointerType !== "mouse" || motionOff()) return;
    const box = el.getBoundingClientRect();
    el.style.setProperty("--ry", `${((e.clientX - box.left) / box.width - 0.5) * 9}deg`);
    el.style.setProperty("--rx", `${(0.5 - (e.clientY - box.top) / box.height) * 6}deg`);
  };
  const untilt = () => {
    tiltRef.current?.style.removeProperty("--rx");
    tiltRef.current?.style.removeProperty("--ry");
  };

  // ---------------------------------------------------------------------------
  // Derived UI values
  // ---------------------------------------------------------------------------
  const asking = ivrState.replace(/_/g, " ").toLowerCase();
  const statusText =
    phoneState === "ringing"
      ? "Incoming call"
      : phoneState === "in_call"
      ? "In call"
      : pendingMissedCall
      ? "Calling…"
      : "Ready to call";
  const callTimerText = `${String(Math.floor(callSeconds / 60)).padStart(2, "0")}:${String(callSeconds % 60).padStart(2, "0")}`;
  const lineText =
    connectionState === "connected" ? "Connected" : connectionState === "connecting" ? "Connecting…" : "Disconnected, reconnecting…";

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------
  return (
    <div className={`handset ${tone} ${phoneState}`} onPointerMove={tilt} onPointerLeave={untilt}>
      <i className="wave-ring" /><i className="wave-ring" /><i className="wave-ring" />
      <div className="tilt" ref={tiltRef}>
        <div className="shell">
          <i className="earpiece" />

          <div className="screen">
            <div className="line"><small className={`net ${connectionState}`}>{lineText}</small>
              {phoneState === "in_call" && <small className="clock">{callTimerText}</small>}</div>
            <h2>{label}</h2>
            <small>{phone}</small>

            <div className="live" key={phoneState} aria-live="polite">
              <b>{statusText}</b>
              {phoneState === "in_call" && (
                <>
                  <div className="bars" ref={waveRef} aria-hidden="true">{Array.from({ length: 21 }, (_, i) => <i key={i} />)}</div>
                  <div className="typed">
                    {recording ? <em className="rec">Recording: say the crop name</em>
                      : typed ? typed.split("").map((d, i) => <span key={`${typed.length}-${i}`}>{d}</span>)
                      : <em>{asking || "connecting"}</em>}
                  </div>
                </>
              )}
              {phoneState === "idle" && (
                <button className="primary" onClick={handleMissedCall} disabled={pendingMissedCall}>
                  <Handset /> {pendingMissedCall ? "Calling…" : "Give Missed Call"}
                </button>
              )}
              {phoneState === "ringing" && <button className="primary answer" onClick={handleAnswer}><Handset /> Answer</button>}
            </div>
            {(notice || audioError) && <p className="alert" role="alert">{notice ?? audioError}</p>}
          </div>

          <button type="button" className="sound" onClick={() => void enableSound()}>
            {soundEnabled ? "Sound enabled — replay prompt" : "Enable sound"}
          </button>

          <Keypad onKey={handleKey} onGreen={handleGreen} onRed={handleRed} state={phoneState} />
        </div>
      </div>

      <div className="under">
        <button className="pill drop" onClick={handleDropCall} disabled={phoneState !== "in_call"}>Drop Call (no hangup)</button>
        <details>
          <summary>Call log</summary>
          <div ref={logRef} className="log">
            {log.length === 0 && <p>No messages yet.</p>}
            {log.map((entry) => (
              <div key={entry.id} className={entry.direction}>
                <span>{entry.time}</span> {entry.direction === "sent" ? "→ " : entry.direction === "received" ? "← " : ""}{entry.json}
              </div>
            ))}
          </div>
        </details>
      </div>
    </div>
  );
};

export default Phone;
