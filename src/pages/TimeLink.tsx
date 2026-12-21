/**
 * [CAMINHO]: src/pages/TimeLink.tsx
 * [MÓDULO]: Chegada do QR Code / link de um clube (/time/crac-10671): acha o clube e abre /entrar com ele já escolhido.
 * Sem internet, clube inexistente ou demora: abre a busca normal, nunca fica travado.
 */
import { useEffect } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { findClubByLink } from "@/lib/club-link";
import { PENDING_VOTE_PARAM, encodePendingVoteParam } from "@/lib/entry-flow";

const MAX_WAIT_MS = 6000;

const TimeLink = () => {
  const { slug } = useParams();
  const { search } = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    let done = false;
    const go = (pv: string | null) => {
      if (done) return;
      done = true;
      const params = new URLSearchParams(search); // mantém ?ref= (embaixador)
      if (pv) params.set(PENDING_VOTE_PARAM, pv);
      const qs = params.toString();
      navigate(`/entrar${qs ? `?${qs}` : ""}`, { replace: true });
    };
    const timer = window.setTimeout(() => go(null), MAX_WAIT_MS);
    findClubByLink(slug)
      .then((club) => go(club ? encodePendingVoteParam(club, []) : null))
      .catch(() => go(null));
    return () => {
      done = true;
      window.clearTimeout(timer);
    };
  }, [slug, search, navigate]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-hc-bg" data-testid="time-link">
      <Loader2 className="h-8 w-8 animate-spin text-hc-orange" aria-label="Carregando" />
    </div>
  );
};

export default TimeLink;
