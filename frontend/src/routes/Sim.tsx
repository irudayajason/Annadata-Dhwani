/**
 * Sim.tsx — browser phone simulator (/sim): two phones, each acting as one seeded demo farmer.
 *
 * Look and motion come from the v2 dashboard: index.html loads /v2/style.css and /v2/art.js; sim.css adds the phones.
 * Contract C6 (the call protocol) is implemented in components/sim/Phone.tsx.
 */
import React, { useEffect, useState } from "react";
import { Phone } from "../components/sim/Phone";

// from /v2/art.js
declare const brand: string;
declare const landscape: (i: number) => string;

// The seeded farmers (db/002_reference.sql, scripts/dev_min_seed.py)
const DEMO_FARMERS: { phone: string; label: string }[] = [
  { phone: "+919800000001", label: "Ramesh, Keregodu" },
  { phone: "+919800000002", label: "Lakshmi, Keregodu" },
  { phone: "+919800000003", label: "Manju, Hosahalli" },
  { phone: "+919800000004", label: "Savitha, Hosahalli" },
  { phone: "+919800000005", label: "Krishnappa, Keregodu" },
  { phone: "+919800000006", label: "Meena, Hosahalli" },
  { phone: "+919800000007", label: "Rajesh, Keregodu" },
  { phone: "+919800000008", label: "Geetha, Hosahalli" },
];

const Html: React.FC<{ className: string; html: string }> = ({ className, html }) => (
  <div className={className} dangerouslySetInnerHTML={{ __html: html }} />
);

const Line: React.FC<{ n: number; start: number; injectBounce: boolean }> = ({ n, start, injectBounce }) => {
  const [phone, setPhone] = useState(DEMO_FARMERS[start].phone);
  const label = DEMO_FARMERS.find((f) => f.phone === phone)?.label ?? phone;
  return (
    <section className="phone-line enter" style={{ animationDelay: `${n * 110}ms` }}>
      <label className="pill farmer">
        <small>Farmer</small>
        <select value={phone} onChange={(e) => setPhone(e.target.value)} aria-label={`Farmer on phone ${n + 1}`}>
          {DEMO_FARMERS.map((f) => <option key={f.phone} value={f.phone}>{f.label}</option>)}
        </select>
      </label>
      <Phone key={phone} phone={phone} label={label} injectBounce={injectBounce} tone={n ? "sage" : "brown"} />
    </section>
  );
};

const Switch: React.FC<{ label: string; on: boolean; onChange: (on: boolean) => void }> = ({ label, on, onChange }) => (
  <label className="switch">{label}
    <input type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked)} />
  </label>
);

export const Sim: React.FC = () => {
  const [injectBounce, setInjectBounce] = useState(false);
  const [motion, setMotion] = useState(localStorage.annaMotion !== "off");   // the same setting as the dashboard profile

  useEffect(() => {
    localStorage.annaMotion = motion ? "on" : "off";
    document.body.classList.toggle("still", !motion);
  }, [motion]);

  return (
    <div className="sim">
      <Html className="field left" html={landscape(1)} />
      <Html className="field right" html={landscape(0)} />
      <div className="sim-top enter">
        <Html className="mark" html={brand} />
        <div className="tools">
          <Switch label="Inject key bounce" on={injectBounce} onChange={setInjectBounce} />
          <Switch label="Motion" on={motion} onChange={setMotion} />
        </div>
      </div>
      <div className="phones">
        <Line n={0} start={0} injectBounce={injectBounce} />
        <Line n={1} start={1} injectBounce={injectBounce} />
      </div>
    </div>
  );
};

export default Sim;
