/**
 * Keypad.tsx — 3×4 DTMF keypad for the phone simulator, with green and red keys.
 *
 * Digits work only during a call. Green calls when idle and answers when ringing; red refuses a ring or hangs up.
 */
import React from "react";

interface KeypadProps {
  onKey: (key: string) => void;
  onGreen: () => void;
  onRed: () => void;
  state: "idle" | "ringing" | "in_call";
}

const KEYS: [string, string][] = [
  ["1", ""], ["2", "ABC"], ["3", "DEF"],
  ["4", "GHI"], ["5", "JKL"], ["6", "MNO"],
  ["7", "PQRS"], ["8", "TUV"], ["9", "WXYZ"],
  ["*", ""], ["0", "+"], ["#", ""],
];

export const Handset: React.FC<{ down?: boolean }> = ({ down }) => (
  <svg className={down ? "down" : ""} width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
  </svg>
);

/** The ripple starts again on every press. */
function press(e: React.PointerEvent<HTMLButtonElement>) {
  const key = e.currentTarget;
  if (key.disabled) return;
  key.classList.remove("hit");
  void key.offsetWidth;
  key.classList.add("hit");
}

export const Keypad: React.FC<KeypadProps> = ({ onKey, onGreen, onRed, state }) => (
  <div className="keypad">
    <button className="call" disabled={state === "in_call"} onClick={onGreen} aria-label="Green key"><Handset /></button>
    <button className="end" disabled={state === "idle"} onClick={onRed} aria-label="Red key (hang up)"><Handset down /></button>
    {KEYS.map(([key, letters]) => (
      <button key={key} className="digit" disabled={state !== "in_call"} onPointerDown={press} onClick={() => onKey(key)} aria-label={`Key ${key}`}>
        <b>{key}</b>{letters && <small>{letters}</small>}
      </button>
    ))}
  </div>
);

export default Keypad;
