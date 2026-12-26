// Owner: Darshan. The dashboard is the v2 site in public/v2/. This React build serves one screen only: the phone
// simulator. Any other address goes to the v2 dashboard, so the retired screens in routes/ can never be opened.
import { useEffect } from "react";
import Sim from "./routes/Sim";

const isSim = /^\/sim(\/|$)/.test(window.location.pathname);

export default function App() {
  useEffect(() => {
    if (!isSim) window.location.replace(import.meta.env.DEV ? "/v2/index.html" : "/v2/");
  }, []);
  return isSim ? <Sim /> : null;
}
