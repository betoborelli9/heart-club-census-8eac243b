/**
 * [CAMINHO]: src/components/stats/LeadersPodium.tsx
 * [MÓDULO]: "Os líderes" — pódio em velas com os 3 primeiros de verdade da região: 1º no meio e mais alto, 2º à esquerda, 3º à direita.
 * Escudo + porcentagem (número de votos só quando o censo já pode mostrar). Ouro, prata e bronze; se o time do torcedor estiver
 * no pódio, a vela dele fica na cor do clube e os rivais ficam nas cores de medalha.
 */
import { ClubLogo } from "@/components/ClubLogo";

export type PodiumEntry = { club: string; logo?: string; pct: string | null; votesText?: string | null; isMine?: boolean };

const MEDAL = [
  { label: "1º", body: "linear-gradient(180deg,#FFB37A 0%,#C99A12 100%)", glow: "rgba(255,179,122,0.55)", h: 104 },
  { label: "2º", body: "linear-gradient(180deg,#DDE2E8 0%,#8E96A1 100%)", glow: "rgba(221,226,232,0.45)", h: 80 },
  { label: "3º", body: "linear-gradient(180deg,#D99455 0%,#9A5F2B 100%)", glow: "rgba(217,148,85,0.45)", h: 62 },
];

/** ordem na tela: 2º, 1º, 3º (a ordem no HTML é 1º, 2º, 3º — o `order` do CSS embaralha só o visual) */
const VISUAL_ORDER = [2, 1, 3];

/** variant "medals": ouro, prata e bronze (Ranking). variant "rivals": rivais em cinza e a vela do time do torcedor na cor dele (Painel). */
export function LeadersPodium({ entries, accent, variant = "medals" }: { entries: PodiumEntry[]; accent: string; variant?: "medals" | "rivals" }) {
  const top = entries.slice(0, 3);
  if (top.length === 0) return null;
  return (
    <div className="flex items-end justify-center gap-3" data-testid="leaders-podium">
      {top.map((e, i) => {
        const m = MEDAL[i];
        const grey = variant === "rivals";
        const body = e.isMine ? `linear-gradient(180deg,${accent} 0%,${accent}AA 100%)` : grey ? "linear-gradient(180deg,#7A7A7A 0%,#3E3E3E 100%)" : m.body;
        const glow = e.isMine ? `${accent}99` : grey ? "rgba(150,150,150,0.25)" : m.glow;
        return (
          <div key={e.club} className="flex min-w-0 flex-1 flex-col items-center" style={{ order: VISUAL_ORDER[i] }} data-testid="podium-slot" data-place={i + 1}>
            <span className="flex h-[58px] w-[58px] items-center justify-center rounded-full bg-white" style={{ boxShadow: `0 0 18px ${glow}` }}>
              <ClubLogo src={e.logo} alt={e.club} clubName={e.club} size="md" />
            </span>
            {e.pct ? (
              <span className="mt-1 text-[22px] font-black leading-none text-white/95" data-testid="row-share">
                {e.pct}
              </span>
            ) : (
              <span className="mt-1 text-[22px] font-black leading-none text-white/40">–</span>
            )}
            {e.votesText && <span className="text-[10px] text-white/50">{e.votesText}</span>}
            {/* vela: haste + corpo + haste */}
            <div className="mt-2 flex flex-col items-center">
              <span className="h-3 w-[2px]" style={{ background: m.glow }} />
              <span className="w-[54px] rounded-xl" style={{ height: m.h, background: body, boxShadow: `0 0 16px ${glow}` }} />
              <span className="h-3 w-[2px]" style={{ background: m.glow }} />
            </div>
            <p className="mt-1 max-w-full truncate text-center text-[12px] text-white/80">
              {grey ? null : <>{m.label} · </>}<span className={e.isMine ? "font-black text-white" : ""}>{e.club}</span>
            </p>
          </div>
        );
      })}
    </div>
  );
}
