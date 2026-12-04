/**
 * [CAMINHO]: src/pages/Parceiro.tsx
 * [MÓDULO]: PAINEL DO PARCEIRO — página exclusiva, só para parceiro autorizado (ou admin/master).
 * Números SOMADOS do censo, atualizando sozinhos a cada 15 s ("ao vivo"). Nunca mostra dado de uma pessoa
 * (o banco só devolve somas e grupos com 3+ pessoas). As visitas por página NÃO estão aqui: só no Admin.
 * Visual novo (dez/2026): cartões, títulos e botões do design novo; números e nomes nunca quebram nem vazam no celular.
 * Só a aparência mudou: os dados, quem pode ver e a atualização a cada 15 s são os mesmos.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { animate, motion } from "framer-motion";
import { ArrowLeft, Briefcase, FileDown, Globe2, Loader2, MapPin, Megaphone, Radio, Trophy, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useUser } from "@/contexts/UserContext";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { usePartnerStatus } from "@/hooks/usePartnerStatus";
import { cn } from "@/lib/utils";

type Item = { nome: string; n: number };
type Geo = { top: Item[]; outros: number };
type Overview = {
  gerado_em: string;
  totais: { torcedores: number; clubes: number; paises: number; cidades: number; h24: number; d7: number; d30: number };
  por_dia: { dia: string; n: number }[];
  clubes: Item[];
  paises: Geo;
  estados: Geo;
  cidades: Geo;
  genero: { resp: number; homens: number; mulheres: number; outros: number };
  idade: { resp: number; ate20: number; f21_35: number; f36_50: number; f51: number };
  profissoes: { resp: number; top: Item[] };
  embaixadores: { indicacoes: number; compartilhamentos: number };
};

const rpc = supabase.rpc.bind(supabase) as unknown as (
  fn: string,
) => Promise<{ data: unknown; error: { message: string } | null }>;

const pct = (n: number, total: number) => (total > 0 ? Math.round((n / total) * 100) : 0);
const fmt = (n: number) => new Intl.NumberFormat().format(n);

/** Número que "corre" até o valor novo (efeito de contador ao vivo). */
function Counter({ value, className = "" }: { value: number; className?: string }) {
  const [shown, setShown] = useState(value);
  const prev = useRef(value);
  useEffect(() => {
    const controls = animate(prev.current, value, {
      duration: 0.9,
      ease: "easeOut",
      onUpdate: (v) => setShown(Math.round(v)),
    });
    prev.current = value;
    return () => controls.stop();
  }, [value]);
  return <span className={`tabular-nums ${className}`}>{fmt(shown)}</span>;
}

function Panel({ icon: Icon, title, children, className = "" }: { icon: typeof Users; title: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-card-lg border border-white/[.07] bg-hc-surface p-5 lg:p-7", className)}>
      <h2 className="mb-4 flex items-center gap-3 font-display text-[22px] font-bold uppercase leading-tight lg:text-[24px]">
        <span className="grid h-10 w-10 flex-none place-items-center rounded-full bg-hc-surface-2 text-hc-orange">
          <Icon className="h-5 w-5" strokeWidth={1.8} aria-hidden />
        </span>
        <span className="min-w-0">{title}</span>
      </h2>
      {children}
    </section>
  );
}

function Rows({ items, total, outros, outrosLabel }: { items: Item[]; total: number; outros?: number; outrosLabel: string }) {
  const max = Math.max(1, ...items.map((i) => i.n));
  return (
    <div className="space-y-3.5">
      {items.map((i, idx) => (
        <div key={i.nome} className="flex items-start gap-2.5" data-testid="partner-row">
          <span className="w-5 flex-none pt-px text-center text-[14px] font-semibold tabular-nums text-hc-muted">{idx + 1}</span>
          <div className="min-w-0 flex-1">
            {/* nome inteiro (quebra a linha se precisar) e o número sempre numa linha só */}
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 break-words text-[15px] leading-snug text-hc-text">{i.nome}</span>
              <span className="flex-none whitespace-nowrap text-right text-[15px] font-semibold tabular-nums">
                {fmt(i.n)} <span className="text-hc-muted">{pct(i.n, total)}%</span>
              </span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-hc-surface-3">
              <motion.div
                className="h-full rounded-full bg-hc-orange"
                initial={{ width: 0 }}
                animate={{ width: `${Math.max(3, (i.n / max) * 100)}%` }}
                transition={{ duration: 0.8, ease: "easeOut" }}
              />
            </div>
          </div>
        </div>
      ))}
      {!!outros && outros > 0 && (
        <p className="pl-[30px] text-[14px] text-hc-muted">
          {outrosLabel}: {fmt(outros)} ({pct(outros, total)}%)
        </p>
      )}
    </div>
  );
}

/** Rosca de gênero em SVG simples. */
function Donut({ parts }: { parts: { n: number; color: string; label: string }[] }) {
  const total = parts.reduce((a, b) => a + b.n, 0);
  const R = 42;
  const C = 2 * Math.PI * R;
  let acc = 0;
  return (
    <div className="flex items-center gap-5">
      <svg viewBox="0 0 100 100" className="h-28 w-28 flex-none -rotate-90" aria-hidden>
        <circle cx="50" cy="50" r={R} fill="none" stroke="rgba(255,255,255,.08)" strokeWidth="14" />
        {total > 0 &&
          parts.map((p) => {
            const len = (p.n / total) * C;
            const el = (
              <circle
                key={p.label}
                cx="50"
                cy="50"
                r={R}
                fill="none"
                stroke={p.color}
                strokeWidth="14"
                strokeDasharray={`${len} ${C - len}`}
                strokeDashoffset={-acc}
              />
            );
            acc += len;
            return el;
          })}
      </svg>
      <div className="space-y-2 text-[15px]">
        {parts.map((p) => (
          <p key={p.label} className="flex items-center gap-2 text-hc-text-2">
            <i className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: p.color }} />
            {p.label} <b className="text-hc-text">{pct(p.n, total)}%</b>
          </p>
        ))}
      </div>
    </div>
  );
}

/** Gráfico de área dos últimos 30 dias. */
function Growth({ days }: { days: { dia: string; n: number }[] }) {
  const W = 600;
  const H = 140;
  const max = Math.max(1, ...days.map((d) => d.n));
  const step = days.length > 1 ? W / (days.length - 1) : W;
  const pts = days.map((d, i) => [i * step, H - 10 - (d.n / max) * (H - 30)] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const area = `${line} L${W},${H} L0,${H} Z`;
  const last = pts.length > 0 ? pts[pts.length - 1] : null;
  return (
    <div className="relative pr-1.5 pt-1.5">{/* folga para o ponto final não ser cortado */}
      <svg viewBox={`0 0 ${W} ${H}`} className="h-36 w-full overflow-visible" preserveAspectRatio="none" aria-hidden>
        <defs>
          <linearGradient id="gr" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FF6B00" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#FF6B00" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={area} fill="url(#gr)" />
        <path d={line} fill="none" stroke="#FF8A3D" strokeWidth="2.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      </svg>
      {last && (
        <span
          className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_0_3px_rgba(255,107,0,.35)]"
          // o gráfico ocupa a largura menos 6 px (espaço do ponto) e tem 144 px de altura, 6 px abaixo do topo
          style={{ left: `calc((100% - 6px) * ${last[0] / W})`, top: `${6 + (last[1] / H) * 144}px` }}
          aria-hidden
        />
      )}
    </div>
  );
}

const Parceiro = () => {
  const navigate = useNavigate();
  const { t, language } = useTranslationApp();
  const { isAuthReady, isAuthenticated } = useUser();
  const { isPartner, ready } = usePartnerStatus();
  const [data, setData] = useState<Overview | null>(null);
  const [failed, setFailed] = useState(false);
  const [secs, setSecs] = useState(0);
  const fetchedAt = useRef<number>(Date.now());

  // Porteiro: só parceiro autorizado (o banco também recusa os demais)
  useEffect(() => {
    if (!isAuthReady || !ready) return;
    if (!isAuthenticated || !isPartner) navigate("/dashboard", { replace: true });
  }, [isAuthReady, ready, isAuthenticated, isPartner, navigate]);

  const load = useCallback(async () => {
    const { data: res, error } = await rpc("partner_get_overview");
    if (error || !res) {
      setFailed(true);
      return;
    }
    setFailed(false);
    setData(res as Overview);
    fetchedAt.current = Date.now();
    setSecs(0);
  }, []);

  useEffect(() => {
    if (!isPartner) return;
    void load();
    const poll = setInterval(() => {
      if (!document.hidden) void load();
    }, 15_000);
    const tick = setInterval(() => setSecs(Math.round((Date.now() - fetchedAt.current) / 1000)), 1000);
    return () => {
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [isPartner, load]);

  const countryName = (code: string) => {
    try {
      return new Intl.DisplayNames([language], { type: "region" }).of(code.toUpperCase()) || code;
    } catch {
      return code;
    }
  };

  if (!isAuthReady || !ready || !isPartner) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-hc-bg">
        <Loader2 className="h-8 w-8 animate-spin text-hc-orange" />
      </div>
    );
  }

  const T = data?.totais;
  const outrosLabel = t("partner.others");

  return (
    <div className="min-h-screen bg-hc-bg pb-36 text-hc-text lg:pb-16" data-testid="partner-page">
      <main className="mx-auto max-w-container space-y-5 px-5 pt-5 lg:space-y-7 lg:px-8 lg:pt-14">
        {/* Título + ao vivo */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={() => navigate("/dashboard")}
              className="hc-press mt-0.5 grid h-11 w-11 flex-none place-items-center rounded-full bg-hc-surface-2 lg:mt-3 lg:h-12 lg:w-12"
              aria-label={t("partner.back")}
            >
              <ArrowLeft className="h-5 w-5" aria-hidden />
            </button>
            <div className="min-w-0">
              <p className="text-[13px] font-semibold uppercase tracking-[.08em] text-hc-orange-text">Heart Club</p>
              <h1 className="font-display text-[40px] font-extrabold uppercase leading-[.95] lg:text-[64px]">{t("partner.p_title")}</h1>
            </div>
          </div>
          <span
            className="flex w-fit items-center gap-2 rounded-full bg-[var(--hc-success-bg)] px-4 py-2 text-[14px] font-semibold text-[var(--hc-success-text)]"
            data-testid="partner-live"
          >
            <span className="relative flex h-2 w-2" aria-hidden>
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--hc-success)] opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-[var(--hc-success)]" />
            </span>
            {failed ? t("partner.reconnecting") : t("partner.live")}
            <span className="font-normal opacity-80">· {t("partner.updated", { s: secs })}</span>
          </span>
        </div>

        {!data || !T ? (
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-36 animate-pulse rounded-card-lg bg-hc-surface" />
            ))}
          </div>
        ) : (
          <>
            {/* KPIs */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-5">
              {[
                { label: t("partner.k_fans"), v: T.torcedores, icon: Users, hot: true },
                { label: t("partner.k_clubs"), v: T.clubes, icon: Trophy },
                { label: t("partner.k_countries"), v: T.paises, icon: Globe2 },
                { label: t("partner.k_cities"), v: T.cidades, icon: MapPin },
              ].map((k) => (
                <div
                  key={k.label}
                  className={cn("min-w-0 rounded-card-lg border p-5 lg:p-6", k.hot ? "border-hc-orange bg-[var(--hc-orange-bg)]" : "border-white/[.07] bg-hc-surface")}
                >
                  <k.icon className="mb-3 h-6 w-6 text-hc-orange" strokeWidth={1.8} aria-hidden />
                  <Counter value={k.v} className="block truncate font-display text-[40px] font-extrabold leading-none lg:text-[56px]" />
                  <p className="mt-2 truncate text-[13px] font-semibold uppercase tracking-[.06em] text-hc-muted lg:text-[14px]">{k.label}</p>
                </div>
              ))}
            </div>

            {/* Crescimento */}
            <Panel icon={Radio} title={t("partner.growth")}>
              <div className="mb-4 flex flex-wrap gap-2">
                {[
                  { l: t("partner.new_24h"), v: T.h24 },
                  { l: t("partner.new_7d"), v: T.d7 },
                  { l: t("partner.new_30d"), v: T.d30 },
                ].map((c) => (
                  <span key={c.l} className="rounded-full bg-hc-surface-2 px-3.5 py-1.5 text-[14px]">
                    <b className="font-semibold text-hc-orange-text">+{fmt(c.v)}</b> <span className="text-hc-muted">· {c.l}</span>
                  </span>
                ))}
              </div>
              <Growth days={data.por_dia} />
            </Panel>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:items-start lg:gap-7">
              <Panel icon={Trophy} title={t("partner.top_clubs")}>
                <Rows items={data.clubes} total={T.torcedores} outrosLabel={outrosLabel} />
              </Panel>

              <div className="space-y-5 lg:space-y-7">
                <Panel icon={Globe2} title={t("partner.countries")}>
                  <Rows
                    items={data.paises.top.map((p) => ({ ...p, nome: countryName(p.nome) }))}
                    total={T.torcedores}
                    outros={data.paises.outros}
                    outrosLabel={outrosLabel}
                  />
                </Panel>
                <Panel icon={MapPin} title={t("partner.cities")}>
                  <Rows items={data.cidades.top} total={T.torcedores} outros={data.cidades.outros} outrosLabel={outrosLabel} />
                </Panel>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3 lg:items-start lg:gap-7">
              <Panel icon={Users} title={t("raiox.gender")}>
                {data.genero.resp > 0 ? (
                  <Donut
                    parts={[
                      { n: data.genero.homens, color: "#FF6B00", label: t("raiox.men") },
                      { n: data.genero.mulheres, color: "#fcd34d", label: t("raiox.women") },
                      { n: data.genero.outros, color: "#a1a1aa", label: t("raiox.others") },
                    ]}
                  />
                ) : (
                  <p className="text-[15px] text-hc-muted">—</p>
                )}
              </Panel>
              <Panel icon={Users} title={t("raiox.age")}>
                <Rows
                  items={[
                    { nome: t("raiox.age_20"), n: data.idade.ate20 },
                    { nome: t("raiox.age_21_35"), n: data.idade.f21_35 },
                    { nome: t("raiox.age_36_50"), n: data.idade.f36_50 },
                    { nome: t("raiox.age_51"), n: data.idade.f51 },
                  ]}
                  total={data.idade.resp}
                  outrosLabel={outrosLabel}
                />
              </Panel>
              <Panel icon={Briefcase} title={t("raiox.jobs")}>
                {data.profissoes.top.length > 0 ? (
                  <Rows items={data.profissoes.top} total={data.profissoes.resp} outrosLabel={outrosLabel} />
                ) : (
                  <p className="text-[15px] text-hc-muted">{t("raiox.jobs_none")}</p>
                )}
              </Panel>
            </div>

            <Panel icon={Megaphone} title={t("partner.ambassadors")}>
              {/* os dois números lado a lado; em tela estreita o segundo desce (a legenda nunca quebra no meio) */}
              <div className="flex flex-wrap gap-x-12 gap-y-5">
                <div>
                  <Counter value={data.embaixadores.indicacoes} className="block font-display text-[36px] font-extrabold leading-none lg:text-[44px]" />
                  <p className="mt-1.5 whitespace-nowrap text-[13px] font-semibold uppercase tracking-[.06em] text-hc-muted">{t("partner.referrals")}</p>
                </div>
                <div>
                  <Counter value={data.embaixadores.compartilhamentos} className="block font-display text-[36px] font-extrabold leading-none lg:text-[44px]" />
                  <p className="mt-1.5 whitespace-nowrap text-[13px] font-semibold uppercase tracking-[.06em] text-hc-muted">{t("partner.shares")}</p>
                </div>
              </div>
            </Panel>

            <Panel icon={FileDown} title={t("report.pdf_panel")}>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => navigate("/parceiro/relatorio?s=completo")}
                  type="button"
                  className="hc-press flex h-12 items-center rounded-full bg-hc-orange px-6 text-[15px] font-bold text-hc-bg"
                >
                  {t("report.pdf_full")}
                </button>
                {[
                  ["crescimento", t("partner.growth")],
                  ["clubes", t("partner.top_clubs")],
                  ["geografia", t("report.geo")],
                  ["genero", t("raiox.gender")],
                  ["idade", t("raiox.age")],
                  ["profissoes", t("raiox.jobs")],
                  ["embaixadores", t("partner.ambassadors")],
                ].map(([k, label]) => (
                  <button
                    key={k}
                    onClick={() => navigate(`/parceiro/relatorio?s=${k}`)}
                    type="button"
                    className="hc-press flex h-12 items-center rounded-full border border-white/[.12] px-5 text-[15px] font-semibold text-hc-text-2 hover:border-white/[.24] hover:text-hc-text"
                  >
                    {label}
                  </button>
                ))}
              </div>
              <p className="mt-4 text-[14px] text-hc-muted">{t("report.pdf_hint")}</p>
            </Panel>

            <p className="pt-2 text-center text-[14px] text-hc-muted">{t("partner.footer_note")}</p>
          </>
        )}
      </main>
    </div>
  );
};

export default Parceiro;
