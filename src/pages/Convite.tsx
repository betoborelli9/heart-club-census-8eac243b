/**
 * 📁 src/pages/Convite.tsx
 * 🎟️ Redirecionamento — o link do convite cai DIRETO na porta de entrada (escolher o time → Google/e-mail → voto).
 * Guarda o ref code (localStorage + na própria URL, para sobreviver ao salto Instagram → Chrome) para creditar o embaixador.
 */
import { useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { anonymousTarget } from "@/lib/entry-flow";

const Convite = () => {
  const [params] = useSearchParams();
  const navigate = useNavigate();

  useEffect(() => {
    const ref = params.get("ref") || "";
    if (ref) {
      try {
        localStorage.setItem("hc_ref_code", ref);
        localStorage.setItem("hc_ref_at", new Date().toISOString());
      } catch {}
    }
    navigate(ref ? `${anonymousTarget()}?ref=${encodeURIComponent(ref)}` : anonymousTarget(), { replace: true });
  }, [params, navigate]);

  return null;
};

export default Convite;
