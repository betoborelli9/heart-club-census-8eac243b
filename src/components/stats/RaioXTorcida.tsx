/**
 * [CAMINHO]: src/components/stats/RaioXTorcida.tsx
 * [MÓDULO]: "RAIO-X DA TORCIDA" — números SOMADOS de um clube (gênero, faixa etária, profissões, cidades).
 * Os números chegam prontos do banco (public_get_raio_x), que já aplica as regras de privacidade:
 * mínimo de 30 respostas por bloco e profissão/cidade só com 3+ pessoas. Aqui só desenhamos.
 * Público: qualquer torcedor vê o clube dele ou pesquisa outro clube. Nunca aparece dado de uma pessoa.
 */
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Briefcase, CalendarRange, Lock, MapPin, Share2, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useTranslationApp } from "@/hooks/useTranslationApp";

type Block<T> = ({ resp: number } & Partial<T>) | undefined;
type RaioX = {
  minimo: number;
  total_votos: number;
  genero?: Block<{ homens: number; mulheres: number; outros: number }>;
  idade?: Block<{ ate20: number; f21_35: number; f36_50: number; f51: number }>;
  profissoes?: Block<{ top: { nome: string; n: number }[]; outras: number }>;
  cidades?: Block<{ top: { nome: string; n: number }[]; outras: number }>;
};

const CACHE = new Map<string, { at: number; data: RaioX }>();
const TTL_MS = 5 * 60 * 1000;

const pct = (n: number, total: number) => (total > 0 ? Math.round((n / total) * 100) : 0);

function Bar({ value, tone = "bg-hc-orange" }: { value: number; tone?: string }) {
  return (
    <div className="h-2 flex-1 overflow-hidden rounded-full bg-hc-surface-3">
      <motion.div
        className={`h-full rounded-full ${tone}`}
        initial={{ width: 0 }}
        animate={{ width: `${Math.max(2, Math.min(100, value))}%` }}
        transition={{ duration: 0.7, ease: "easeOut" }}
      />
    </div>
  );
}

function Card({ icon: Icon, title, children }: { icon: typeof Users; title: string; children: React.ReactNode }) {
  return (
    <div className="relative overflow-hidden rounded-card border border-white/[.08] p-3.5 xl:p-4">
      <p className="relative mb-3 flex items-center gap-2 text-[14px] font-bold uppercase tracking-[.04em] text-hc-orange-text xl:text-[15px]">
        <Icon className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden /> {title}
      </p>
      {children}
    </div>
  );
}

type Skeleton = "split" | "bands" | "list" | "cities";

/** Silhueta de gráfico apagada (4 barras): dá a pista do que será liberado, sem mostrar número nenhum. */
function SkeletonChart({ kind }: { kind: Skeleton }) {
  const heights = kind === "split" ? [55, 90, 35, 70] : kind === "bands" ? [50, 85, 35, 65] : kind === "list" ? [45, 80, 30, 60] : [40, 75, 30, 55];
  return (
    <div aria-hidden className="flex h-12 items-end gap-1.5" data-testid="raiox-skeleton">
      {heights.map((h, i) => (
        <span key={i} className="flex-1 rounded-md bg-hc-surface-3" style={{ height: `${h}%` }} />
      ))}
    </div>
  );
}

function Locked({ total, min, kind }: { total: number; min: number; kind: Skeleton }) {
  const { t } = useTranslationApp();
  const enough = total >= min;
  return (
    <div className="space-y-3">
      <SkeletonChart kind={kind} />
      <p className="flex items-center justify-center gap-1 whitespace-nowrap text-[13px] leading-none text-hc-text-2" data-testid="raiox-locked">
        <Lock className="h-4 w-4 flex-none" aria-hidden /> {enough ? t("raiox.need_answers_short") : t("raiox.unlock_at", { n: min })}
      </p>
    </div>
  );
}

export default function RaioXTorcida({ clubName, onRally, clubLabel }: { clubName: string | null; onRally?: () => void; clubLabel?: string }) {
  const { t } = useTranslationApp();
  const [data, setData] = useState<RaioX | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!clubName) return;
    const hit = CACHE.get(clubName);
    if (hit && Date.now() - hit.at < TTL_MS) {
      setData(hit.data);
      setFailed(false);
      return;
    }
    let alive = true;
    setData(null);
    setFailed(false);
    (async () => {
      const { data: res, error } = await supabase.rpc("public_get_raio_x" as any, { p_club: clubName });
      if (!alive) return;
      if (error || !res) {
        console.warn("[RAIO-X] não carregou:", error?.message);
        setFailed(true);
        return;
      }
      CACHE.set(clubName, { at: Date.now(), data: res as RaioX });
      setData(res as RaioX);
    })();
    return () => {
      alive = false;
    };
  }, [clubName]);

  if (!clubName || failed) return null;

  const min = data?.minimo ?? 30;
  const total = data?.total_votos ?? 0; // meta única: torcedores do clube (a mesma para os 4 quadros)

  const gender = data?.genero;
  const genderReady = !!gender && gender.homens !== undefined;
  const age = data?.idade;
  const ageReady = !!age && age.f21_35 !== undefined;
  const jobs = data?.profissoes;
  const jobsReady = !!jobs && jobs.top !== undefined;
  const cities = data?.cidades;
  const citiesReady = !!cities && cities.top !== undefined;

  const bands = ageReady
    ? [
        { key: "age_20", n: age!.ate20 ?? 0 },
        { key: "age_21_35", n: age!.f21_35 ?? 0 },
        { key: "age_36_50", n: age!.f36_50 ?? 0 },
        { key: "age_51", n: age!.f51 ?? 0 },
      ]
    : [];
  const anyLocked = !!data && !(genderReady && ageReady && jobsReady && citiesReady);
  const dominant = bands.reduce((a, b) => (b.n > a.n ? b : a), bands[0] ?? { key: "", n: -1 });

  return (
    <section className="rounded-card-lg border border-white/[.07] bg-hc-surface p-5 lg:p-6" aria-label="Raio-X da torcida" data-testid="raiox">
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-display text-[26px] font-extrabold uppercase leading-tight lg:text-[30px]">{t("raiox.title")}</h2>
        <span className="mt-1.5 flex-none text-[15px] text-hc-muted">{t("raiox.anon")}</span>
      </div>
      <p className="mt-2 text-[16px] leading-snug text-hc-muted">{t("raiox.note_club", { club: clubLabel || clubName })}</p>

      {data && anyLocked && (
        <div className="mt-4" data-testid="raiox-progress">
          <div className="mb-2 flex items-center justify-between gap-3 text-[17px]">
            <span className="font-semibold">{t("raiox.progress", { n: Math.min(total, min), min })}</span>
            {total < min && <span className="font-semibold text-hc-orange-text">{t("raiox.missing_short", { n: min - total })}</span>}
          </div>
          <Bar value={pct(total, min)} />
        </div>
      )}

      {!data ? (
        <div className="mt-4 grid grid-cols-2 gap-3">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-32 animate-pulse rounded-card bg-hc-surface-2" />
          ))}
        </div>
      ) : (
        <div className={`mt-4 grid gap-3 ${anyLocked && !(genderReady || ageReady || jobsReady || citiesReady) ? "grid-cols-2" : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2"}`}>
          {/* GÊNERO */}
          <Card icon={Users} title={t("raiox.gender")}>
            {genderReady ? (
              <div className="space-y-3">
                <div className="flex h-3 overflow-hidden rounded-full bg-white/10">
                  <div className="bg-hc-orange" style={{ width: `${pct(gender!.homens ?? 0, gender!.resp)}%` }} />
                  <div className="bg-amber-300" style={{ width: `${pct(gender!.mulheres ?? 0, gender!.resp)}%` }} />
                  <div className="bg-white/40" style={{ width: `${pct(gender!.outros ?? 0, gender!.resp)}%` }} />
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-[14px]">
                  <span className="text-hc-text-2">
                    <i className="mr-1 inline-block h-2 w-2 rounded-full bg-hc-orange" />
                    {t("raiox.men")} <b>{pct(gender!.homens ?? 0, gender!.resp)}%</b>
                  </span>
                  <span className="text-hc-text-2">
                    <i className="mr-1 inline-block h-2 w-2 rounded-full bg-amber-300" />
                    {t("raiox.women")} <b>{pct(gender!.mulheres ?? 0, gender!.resp)}%</b>
                  </span>
                  {(gender!.outros ?? 0) > 0 && (
                    <span className="text-hc-muted">
                      <i className="mr-1 inline-block h-2 w-2 rounded-full bg-white/40" />
                      {t("raiox.others")} <b>{pct(gender!.outros ?? 0, gender!.resp)}%</b>
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <Locked total={total} min={min} kind="split" />
            )}
          </Card>

          {/* FAIXA ETÁRIA */}
          <Card icon={CalendarRange} title={t("raiox.age")}>
            {ageReady ? (
              <div className="space-y-2">
                {bands.map((b) => (
                  <div key={b.key} className="flex items-center gap-2">
                    <span className={`w-24 shrink-0 text-[13px] ${b.key === dominant.key ? "font-black text-hc-orange-text" : "text-hc-text-2"}`}>
                      {t(`raiox.${b.key}`)}
                    </span>
                    <Bar value={pct(b.n, age!.resp)} tone={b.key === dominant.key ? "bg-hc-orange" : "bg-white/40"} />
                    <span className="w-9 shrink-0 text-right text-[13px] font-black tabular-nums">{pct(b.n, age!.resp)}%</span>
                  </div>
                ))}
                <p className="pt-1 text-[13px] text-hc-muted">
                  {t("raiox.dominant")}: <b className="text-hc-orange-text">{t(`raiox.${dominant.key}`)}</b>
                </p>
              </div>
            ) : (
              <Locked total={total} min={min} kind="bands" />
            )}
          </Card>

          {/* TOP PROFISSÕES */}
          <Card icon={Briefcase} title={t("raiox.jobs")}>
            {jobsReady ? (
              (jobs!.top ?? []).length > 0 ? (
                <div className="space-y-2">
                  {(jobs!.top ?? []).map((j) => (
                    <div key={j.nome} className="flex items-center gap-2">
                      <span className="w-28 shrink-0 truncate text-[13px] text-hc-text-2" title={j.nome}>
                        {j.nome}
                      </span>
                      <Bar value={pct(j.n, jobs!.resp)} />
                      <span className="w-9 shrink-0 text-right text-[13px] font-black tabular-nums">{pct(j.n, jobs!.resp)}%</span>
                    </div>
                  ))}
                  {(jobs!.outras ?? 0) > 0 && (
                    <p className="text-[13px] text-hc-muted">
                      {t("raiox.other_label")}: {pct(jobs!.outras ?? 0, jobs!.resp)}%
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-[14px] text-hc-muted">{t("raiox.jobs_none")}</p>
              )
            ) : (
              <Locked total={total} min={min} kind="list" />
            )}
          </Card>

          {/* PRINCIPAIS REDUTOS */}
          <Card icon={MapPin} title={t("raiox.cities")}>
            {citiesReady ? (
              (cities!.top ?? []).length > 0 ? (
                <div className="space-y-2">
                  {(cities!.top ?? []).map((c, i) => (
                    <div key={c.nome} className="flex items-center gap-2">
                      <span className="w-5 shrink-0 text-[13px] font-black italic text-hc-muted">#{i + 1}</span>
                      <span className="w-24 shrink-0 truncate text-[13px] text-hc-text-2" title={c.nome}>
                        {c.nome}
                      </span>
                      <Bar value={pct(c.n, cities!.resp)} />
                      <span className="w-9 shrink-0 text-right text-[13px] font-black tabular-nums">{pct(c.n, cities!.resp)}%</span>
                    </div>
                  ))}
                  {(cities!.outras ?? 0) > 0 && (
                    <p className="text-[13px] text-hc-muted">
                      {t("raiox.other_label")}: {pct(cities!.outras ?? 0, cities!.resp)}%
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-[14px] text-hc-muted">{t("raiox.cities_none")}</p>
              )
            ) : (
              <Locked total={total} min={min} kind="cities" />
            )}
          </Card>
        </div>
      )}

      {anyLocked && onRally && (
        <button
          onClick={onRally}
          className="hc-press mt-4 flex h-14 w-full items-center justify-center gap-2.5 rounded-full bg-hc-orange text-[18px] font-bold text-black"
        >
          <Share2 className="h-5 w-5" aria-hidden /> {total < min ? t("raiox.invite_n", { count: min - total }) : t("raiox.rally_unlock")}
        </button>
      )}
    </section>
  );
}
