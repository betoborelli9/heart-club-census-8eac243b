/**
 * [CAMINHO/ARQUIVO]: src/pages/Correcao.tsx
 * [MÓDULO]: CORRIGIR DADOS do clube do coração (mockup aprovado, tela 10).
 * Ordem: voltar + título + escudo + nome do clube → aviso → cards: Cores oficiais, Clube, Estádio, Competição (com "Tem time
 * feminino"), Rivais → barra "Cancelar" + "Enviar N correção(ões)". No computador: menu de seções à esquerda + formulário.
 * Os campos já vêm com o valor atual; o que foi alterado fica destacado com o valor antigo e o botão conta as alterações.
 *
 * Regra: só o clube do coração (is_original_vote = true); envia para a edge function apply-club-correction, que só APLICA na
 * hora o que a IA CONFIRMOU em fontes da internet (site oficial do clube, Wikipedia, Google etc.). O que ela não confirmar —
 * inclusive cada rival incluído ou retirado — fica "pending" para o administrador dar o veredito no Admin.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Check, Info, Loader2, Plus, Sparkles, AlertTriangle } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { useUser } from "@/contexts/UserContext";
import { supabase } from "@/integrations/supabase/client";
import { resolveColorToHex } from "@/lib/color-names";
import RivalsCombobox from "@/components/correcao/RivalsCombobox";
import { ClubLogo } from "@/components/ClubLogo";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { clubDisplayName, countryDisplayName } from "@/lib/display-names";
import { cn } from "@/lib/utils";

const COLOR_FIELDS = ["cor_primaria", "cor_secundaria", "cor_terciaria", "cor_quarta"] as const;
const NUMERIC = new Set(["fundado", "estadio_capacidade"]);

interface CacheRow {
  id: number;
  nome: string;
  escudo_url?: string | null;
  cor_primaria: string | null;
  cor_secundaria: string | null;
  cor_terciaria: string | null;
  cor_quarta: string | null;
  apelido?: string | null;
  mascote: string | null;
  fundado: number | null;
  cidade: string | null;
  pais: string | null;
  estadio_nome: string | null;
  estadio_cidade: string | null;
  estadio_capacidade: number | null;
  tem_feminino: boolean | null;
  nome_curto: string | null;
  division: string | null;
  rivais: string[] | null;
}

type TextField = "apelido" | "mascote" | "fundado" | "cidade" | "pais" | "estadio_nome" | "estadio_cidade" | "estadio_capacidade" | "nome_curto" | "division";
const TEXT_FIELDS: TextField[] = ["apelido", "mascote", "fundado", "cidade", "pais", "estadio_nome", "estadio_cidade", "estadio_capacidade", "nome_curto", "division"];

/** Valor do campo como texto (o que aparece no campo). O país aparece em português ("Brazil" → "Brasil"); só vira correção se
 * o torcedor escrever outro país. */
const asText = (v: unknown, k?: string) => {
  const s = v === null || v === undefined ? "" : String(v);
  return k === "pais" && s ? countryDisplayName(s) : s;
};
/** Compara como o servidor: sem diferença de maiúscula/espaço; números só pelos dígitos. */
export function fieldChanged(field: string, typed: string, original: string): boolean {
  const a = NUMERIC.has(field) ? typed.replace(/\D/g, "") : typed.trim();
  const b = NUMERIC.has(field) ? original.replace(/\D/g, "") : original.trim();
  if (!a) return false; // campo vazio não é enviado (o servidor ignora vazio)
  return a.toLowerCase() !== b.toLowerCase();
}
const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

export default function Correcao() {
  const navigate = useNavigate();
  const { user, isLoading } = useUser();
  const { toast } = useToast();
  const { t } = useTranslationApp();

  const [clubName, setClubName] = useState<string | null>(null);
  const [cache, setCache] = useState<CacheRow | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [colors, setColors] = useState<string[]>(["", "", "", ""]);
  const [colorSlots, setColorSlots] = useState(2);
  const [editColor, setEditColor] = useState<number | null>(null);
  const [rivais, setRivais] = useState<string[]>([]);
  const [feminino, setFeminino] = useState<boolean>(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [results, setResults] = useState<any[] | null>(null);
  const [active, setActive] = useState("sec-colors");

  /** Põe na tela os valores atuais do cadastro. */
  const fill = (row: CacheRow | null) => {
    setCache(row);
    const f: Record<string, string> = {};
    TEXT_FIELDS.forEach((k) => (f[k] = asText(row?.[k], k)));
    setForm(f);
    const cs = COLOR_FIELDS.map((k) => asText(row?.[k]).toUpperCase());
    setColors(cs);
    setColorSlots(Math.max(1, cs.reduce((last, c, i) => (c ? i + 1 : last), 0)));
    setEditColor(null);
    setFeminino(Boolean(row?.tem_feminino));
    setRivais(Array.isArray(row?.rivais) ? (row!.rivais as string[]) : []);
  };

  useEffect(() => {
    if (isLoading) return;
    if (!user) {
      navigate("/login");
      return;
    }
    (async () => {
      const { data: vote } = await supabase.from("votos").select("clube_nome").eq("user_id", user.id).eq("is_original_vote", true).maybeSingle();
      if (!vote?.clube_nome) {
        toast({ title: t("correction.no_vote_title"), description: t("correction.no_vote_desc") });
        navigate("/voting");
        return;
      }
      setClubName(vote.clube_nome);
      const { data } = await supabase.from("clubes_cache").select("*").ilike("nome", vote.clube_nome).maybeSingle();
      fill((data as CacheRow) || null);
      setLoading(false);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, isLoading, navigate, toast]);

  // ── o que mudou ──────────────────────────────────────────
  const orig = useMemo(() => {
    const o: Record<string, string> = {};
    TEXT_FIELDS.forEach((k) => (o[k] = asText(cache?.[k], k)));
    COLOR_FIELDS.forEach((k) => (o[k] = asText(cache?.[k]).toUpperCase()));
    return o;
  }, [cache]);
  const origRivais = useMemo(() => (Array.isArray(cache?.rivais) ? (cache!.rivais as string[]) : []), [cache]);

  const colorState = COLOR_FIELDS.map((k, i) => {
    const typed = colors[i] ?? "";
    const hex = typed.trim() ? resolveColorToHex(typed) : null;
    const invalid = !!typed.trim() && !hex;
    const changed = !!hex && hex.toUpperCase() !== (orig[k] || "").toUpperCase();
    return { field: k, typed, hex, invalid, changed };
  });
  const changedText = TEXT_FIELDS.filter((k) => fieldChanged(k, form[k] ?? "", orig[k] ?? ""));
  const rivaisChanged = !sameList(rivais, origRivais);
  const femChanged = feminino !== Boolean(cache?.tem_feminino);
  const count = changedText.length + colorState.filter((c) => c.changed).length + (rivaisChanged ? 1 : 0) + (femChanged ? 1 : 0);
  const hasInvalid = colorState.some((c) => c.invalid);
  const anyRejected = (results ?? []).some((r: any) => r?.status === "rejected");
  const anyPending = (results ?? []).some((r: any) => r?.status === "pending");
  const allApplied = !anyRejected && !anyPending;
  const fieldLabel = (f: string) => (f === "rivais_incluir" ? t("correction.field_add_rival") : f === "rivais_retirar" ? t("correction.field_remove_rival") : f);

  const handleSubmit = async () => {
    if (!cache || count === 0) return;
    if (hasInvalid) {
      toast({ title: t("correction.color_invalid_title"), description: t("correction.color_invalid_desc"), variant: "destructive" });
      return;
    }
    const corrections: Array<{ field: string; value: string }> = [];
    colorState.forEach((c) => c.changed && corrections.push({ field: c.field, value: c.hex! }));
    changedText.forEach((k) => corrections.push({ field: k, value: NUMERIC.has(k) ? (form[k] ?? "").replace(/\D/g, "") : (form[k] ?? "").trim() }));
    if (rivaisChanged) corrections.push({ field: "rivais", value: rivais.join(", ") });
    if (femChanged) corrections.push({ field: "tem_feminino", value: feminino ? "true" : "false" });

    setSubmitting(true);
    setResults(null);
    try {
      const { data, error } = await supabase.functions.invoke("apply-club-correction", { body: { corrections } });
      if (error) throw error;
      setResults(data?.results || []);
      const waiting = (data?.results || []).some((r: any) => r?.status === "pending");
      toast({ title: t("correction.sent_title"), description: t(waiting ? "correction.review_note" : "correction.sent_note") });
      const { data: fresh } = await supabase.from("clubes_cache").select("*").ilike("nome", cache.nome).maybeSingle();
      fill((fresh as CacheRow) || null);
    } catch (e: any) {
      toast({ title: t("correction.send_fail"), description: e?.message || t("common.try_again"), variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  const undoAll = () => fill(cache);
  const cancel = () => (count > 0 ? undoAll() : navigate("/dashboard"));

  // ── menu de seções (computador): acompanha a rolagem ─────
  const sections = [
    { id: "sec-colors", label: t("correction.sec_colors") },
    { id: "sec-club", label: t("correction.sec_club") },
    { id: "sec-stadium", label: t("correction.sec_stadium") },
    { id: "sec-comp", label: t("correction.sec_comp") },
    { id: "sec-rivals", label: t("correction.sec_rivals") },
  ];
  const clickedAt = useRef(0);
  useEffect(() => {
    if (loading) return;
    const els = sections.map((s) => document.getElementById(s.id)).filter(Boolean) as HTMLElement[];
    if (!els.length || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        if (Date.now() - clickedAt.current < 900) return; // durante a rolagem do clique, fica o item clicado
        const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (vis[0]) setActive(vis[0].target.id);
      },
      { rootMargin: "-20% 0px -60% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);
  const goSection = (id: string) => {
    clickedAt.current = Date.now();
    setActive(id);
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-hc-bg" data-testid="correcao-loading">
        <Loader2 className="h-8 w-8 animate-spin text-hc-orange" />
      </div>
    );
  }

  const shownName = clubDisplayName(clubName || "");
  const colorLabels = [t("correction.color_primary"), t("correction.color_secondary"), t("correction.color_tertiary"), t("correction.color_quarta")];
  const card = "scroll-mt-24 rounded-card-lg border border-white/[.07] bg-hc-surface p-[22px] lg:p-7";
  const h2 = "font-display text-[24px] font-bold uppercase leading-tight";

  const field = (k: TextField, label: string, opts: { placeholder?: string; numeric?: boolean; wide?: boolean } = {}) => {
    const changed = changedText.includes(k);
    const old = orig[k];
    const oldShown = NUMERIC.has(k) && old ? Number(old).toLocaleString("pt-BR") : old;
    return (
      <div className={cn("min-w-0", opts.wide && "lg:col-span-2")} key={k}>
        <div className="mb-2 flex items-baseline justify-between gap-3">
          <label htmlFor={`f-${k}`} className="text-[15px] font-semibold text-hc-text-2">
            {label}
          </label>
          {changed && (
            <span className="truncate text-[13px] font-semibold text-hc-orange-text" data-testid={`changed-${k}`}>
              {old ? t("correction.changed_before", { old: oldShown }) : t("correction.changed_empty")}
            </span>
          )}
        </div>
        <input
          id={`f-${k}`}
          value={form[k] ?? ""}
          inputMode={opts.numeric ? "numeric" : undefined}
          placeholder={opts.placeholder}
          onChange={(e) => setForm((p) => ({ ...p, [k]: e.target.value }))}
          className={cn(
            "h-[56px] w-full rounded-input-lg border bg-hc-bg px-5 text-[17px] outline-none transition-colors duration-hc-fast placeholder:text-hc-off",
            changed ? "border-hc-orange" : "border-white/[.12] focus:border-white/30",
          )}
          data-testid={`field-${k}`}
        />
      </div>
    );
  };

  return (
    <div className="min-h-screen overflow-x-clip bg-hc-bg pb-36 text-hc-text lg:pb-16" data-testid="correcao-page">
      <main className="mx-auto max-w-container px-5 pt-5 lg:px-8 lg:pt-10">
        {/* CABEÇALHO — celular: voltar · título · escudo; computador: "Voltar ao início" + escudo · título */}
        <Link to="/dashboard" className="mb-6 hidden items-center gap-2 text-[17px] font-semibold text-hc-text-2 hover:text-hc-text lg:inline-flex" data-testid="back-home">
          <ArrowLeft className="h-5 w-5" aria-hidden /> {t("correction.back_home")}
        </Link>
        <div className="flex items-center gap-4 lg:gap-5">
          <button
            type="button"
            onClick={() => navigate("/dashboard")}
            className="hc-press-icon grid h-12 w-12 flex-none place-items-center rounded-full bg-hc-surface-2 lg:hidden"
            aria-label={t("correction.back")}
            data-testid="back-btn"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden />
          </button>
          <span className="order-last ml-auto grid h-14 w-14 flex-none place-items-center rounded-full bg-hc-surface-2 lg:order-none lg:ml-0 lg:h-20 lg:w-20" data-testid="correcao-crest">
            <ClubLogo src={cache?.escudo_url ?? undefined} alt={shownName} clubName={clubName} size="lg" className="!h-[70%] !w-[70%] object-contain" />
          </span>
          <div className="min-w-0">
            <h1 className="font-display text-[32px] font-extrabold uppercase leading-[.95] min-[400px]:text-[36px] lg:text-[64px]">{t("correction.page_title")}</h1>
            <p className="mt-1 truncate text-[17px] text-hc-muted lg:text-[19px]">{shownName}</p>
          </div>
        </div>

        <div className="mt-6 lg:mt-8 lg:grid lg:grid-cols-[250px_1fr] lg:gap-8">
          {/* MENU DE SEÇÕES (computador) */}
          <nav className="hidden lg:block" aria-label={t("correction.sections")}>
            <ul className="sticky top-24 space-y-1" data-testid="section-menu">
              {sections.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => goSection(s.id)}
                    aria-current={active === s.id ? "true" : undefined}
                    className={cn(
                      "h-[52px] w-full rounded-field px-5 text-left text-[17px] font-semibold transition-colors duration-hc-fast",
                      active === s.id ? "bg-hc-surface-2 text-hc-text" : "text-hc-muted hover:text-hc-text",
                    )}
                  >
                    {s.label}
                  </button>
                </li>
              ))}
            </ul>
          </nav>

          <div className="flex min-w-0 flex-col gap-4">
            {/* AVISO (texto fiel ao que o código faz) */}
            <p className="flex items-start gap-3 rounded-card bg-hc-surface px-5 py-4 text-[15px] leading-normal text-hc-text-2 lg:items-center lg:text-[16px]" data-testid="correcao-notice">
              <Info className="mt-0.5 h-5 w-5 flex-none text-hc-orange lg:mt-0" aria-hidden />
              {t("correction.notice")}
            </p>

            {/* CORES OFICIAIS */}
            <section id="sec-colors" className={card} aria-labelledby="h-colors">
              <h2 id="h-colors" className={h2}>{t("correction.sec_colors")}</h2>
              <p className="mt-1.5 text-[15px] text-hc-muted">{t("correction.colors_hint")}</p>
              <div className="mt-4 flex flex-wrap gap-x-4 gap-y-3" data-testid="color-swatches">
                {colorState.slice(0, colorSlots).map((c, i) => (
                  <button
                    key={c.field}
                    type="button"
                    onClick={() => setEditColor(editColor === i ? null : i)}
                    aria-pressed={editColor === i}
                    className="group flex w-[76px] flex-col items-center gap-2"
                    data-testid={`swatch-${c.field}`}
                  >
                    <span
                      className={cn(
                        "grid h-[68px] w-[68px] place-items-center rounded-tile border transition-shadow duration-hc-fast",
                        c.hex || orig[c.field] ? "border-white/10" : "border-dashed border-hc-dashed",
                        editColor === i && "ring-2 ring-hc-orange ring-offset-2 ring-offset-hc-surface",
                        c.changed && editColor !== i && "ring-2 ring-hc-orange/60 ring-offset-2 ring-offset-hc-surface",
                      )}
                      style={{ background: c.hex || (c.typed ? "transparent" : orig[c.field] || "transparent") }}
                    >
                      {c.invalid && <AlertTriangle className="h-5 w-5 text-red-400" aria-hidden />}
                    </span>
                    <span className={cn("text-[14px]", c.changed ? "font-semibold text-hc-orange-text" : "text-hc-muted")}>{colorLabels[i]}</span>
                  </button>
                ))}
                {colorSlots < 4 && (
                  <button
                    type="button"
                    onClick={() => {
                      setColorSlots((n) => n + 1);
                      setEditColor(colorSlots);
                    }}
                    className="flex w-[76px] flex-col items-center gap-2"
                    data-testid="color-add"
                  >
                    <span className="grid h-[68px] w-[68px] place-items-center rounded-tile border border-dashed border-hc-dashed text-hc-text-2 transition-colors hover:border-hc-faint">
                      <Plus className="h-6 w-6" strokeWidth={1.6} aria-hidden />
                    </span>
                    <span className="text-[14px] text-hc-muted">{t("correction.color_add")}</span>
                  </button>
                )}
              </div>

              {editColor !== null && colorState[editColor] && (
                <div className="mt-4 rounded-card bg-hc-surface-2 p-4" data-testid="color-editor">
                  <label htmlFor="f-color" className="mb-2 block text-[14px] font-semibold text-hc-text-2">
                    {t("correction.color_edit_label", { name: colorLabels[editColor] })}
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="f-color"
                      autoFocus
                      value={colorState[editColor].typed}
                      placeholder={t("correction.color_placeholder")}
                      onChange={(e) => setColors((p) => p.map((v, i) => (i === editColor ? e.target.value : v)))}
                      className={cn(
                        "h-[52px] min-w-0 flex-1 rounded-field border bg-hc-bg px-4 text-[16px] uppercase outline-none placeholder:normal-case placeholder:text-hc-off",
                        colorState[editColor].invalid ? "border-red-500" : "border-white/[.12] focus:border-white/30",
                      )}
                      data-testid="color-input"
                    />
                    <label className="relative grid h-[52px] w-[52px] flex-none cursor-pointer place-items-center overflow-hidden rounded-field border border-white/[.12]" title={t("correction.color_pick")}>
                      <span className="absolute inset-1.5 rounded-[10px]" style={{ background: colorState[editColor].hex || "#000" }} />
                      <input
                        type="color"
                        aria-label={t("correction.color_pick")}
                        value={(colorState[editColor].hex || "#000000").toLowerCase()}
                        onChange={(e) => setColors((p) => p.map((v, i) => (i === editColor ? e.target.value.toUpperCase() : v)))}
                        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                      />
                    </label>
                  </div>
                  {colorState[editColor].invalid && (
                    <p className="mt-2 flex items-start gap-1.5 text-[13px] text-red-400">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-none" aria-hidden /> {t("correction.color_invalid", { val: colorState[editColor].typed })}
                    </p>
                  )}
                  {colorState[editColor].changed && orig[COLOR_FIELDS[editColor]] && (
                    <p className="mt-2 text-[13px] font-semibold text-hc-orange-text">{t("correction.changed_before", { old: orig[COLOR_FIELDS[editColor]] })}</p>
                  )}
                </div>
              )}
            </section>

            {/* CLUBE */}
            <section id="sec-club" className={card} aria-labelledby="h-club">
              <h2 id="h-club" className={h2}>{t("correction.sec_club")}</h2>
              <div className="mt-4 grid grid-cols-1 gap-x-5 gap-y-5 lg:grid-cols-2">
                {field("apelido", t("correction.nickname"))}
                {field("mascote", t("correction.mascot"), { placeholder: t("correction.mascot_ph") })}
                {field("fundado", t("correction.founded_short"), { placeholder: t("correction.founded_ph"), numeric: true })}
                {field("cidade", t("correction.home_city"))}
                {field("pais", t("correction.country"))}
              </div>
            </section>

            {/* ESTÁDIO */}
            <section id="sec-stadium" className={card} aria-labelledby="h-stadium">
              <h2 id="h-stadium" className={h2}>{t("correction.sec_stadium")}</h2>
              <div className="mt-4 grid grid-cols-1 gap-x-5 gap-y-5 lg:grid-cols-2">
                {field("estadio_nome", t("correction.stadium_name"), { wide: true })}
                {field("estadio_cidade", t("correction.stadium_city_short"))}
                {field("estadio_capacidade", t("correction.capacity"), { numeric: true })}
              </div>
            </section>

            {/* COMPETIÇÃO */}
            <section id="sec-comp" className={card} aria-labelledby="h-comp">
              <h2 id="h-comp" className={h2}>{t("correction.sec_comp")}</h2>
              <div className="mt-4 grid grid-cols-1 gap-x-5 gap-y-5 lg:grid-cols-2">
                {field("nome_curto", t("correction.short_name"))}
                {field("division", t("correction.division"), { placeholder: t("correction.division_ph") })}
              </div>
              <div className="mt-5 flex items-center justify-between gap-4">
                <label htmlFor="f-fem" className="text-[16px] font-semibold">
                  {t("correction.has_women_short")}
                  {femChanged && <span className="ml-2 text-[13px] font-semibold text-hc-orange-text">{t("correction.changed_before", { old: feminino ? t("correction.no") : t("correction.yes") })}</span>}
                </label>
                <Switch id="f-fem" checked={feminino} onCheckedChange={setFeminino} tone="hc" data-testid="field-feminino" />
              </div>
            </section>

            {/* RIVAIS */}
            <section id="sec-rivals" className={card} aria-labelledby="h-rivals">
              <h2 id="h-rivals" className={h2}>
                {t("correction.sec_rivals")}
                {rivaisChanged && <span className="ml-3 align-middle font-sans text-[13px] font-semibold normal-case text-hc-orange-text">{t("correction.changed")}</span>}
              </h2>
              <div className="mt-4">
                <RivalsCombobox value={rivais} onChange={setRivais} excludeName={clubName || undefined} placeholder={t("correction.rivals_placeholder")} addLabel={t("correction.add_rival")} />
              </div>
              <p className="mt-3 text-[14px] text-hc-muted">{t("correction.rivals_note2")}</p>
            </section>

            {/* RESULTADO DO ENVIO */}
            {results && results.length > 0 && (
              <section className="rounded-card-lg border border-hc-success/30 bg-hc-success-bg p-[22px]" data-testid="correcao-results">
                <h2 className="flex items-center gap-2 font-display text-[22px] font-bold uppercase">
                  {allApplied ? <Check className="h-5 w-5 text-hc-success" aria-hidden /> : <AlertTriangle className="h-5 w-5 text-hc-orange" aria-hidden />} {t(allApplied ? "correction.sent_title" : "correction.analyzed_title")}
                </h2>
                <p className="mt-1 text-[14px] text-hc-success-text">{t(anyPending ? "correction.review_note" : anyRejected ? "correction.partial_note" : "correction.sent_note")}</p>
                <ul className="mt-3 space-y-2">
                  {results.map((r, i) => (
                    <li key={i} className="rounded-row bg-black/25 px-4 py-3 text-[14px]">
                      <p className="font-semibold">
                        {fieldLabel(r.field)}: <span className={r.status === "rejected" ? "text-hc-text-2 line-through" : "text-hc-text-2"}>{String(r.status === "applied" ? r.applied ?? r.suggested ?? "" : r.suggested ?? "")}</span>
                        {r.status === "rejected" && <span className="text-hc-orange-text"> — {t("correction.rejected")}</span>}
                        {r.status === "pending" && <span className="text-hc-orange-text"> — {t("correction.pending")}</span>}
                      </p>
                      {r.reasoning && r.verdict !== "confirmed" && (
                        <p className="mt-1 flex items-start gap-1.5 text-[13px] text-hc-muted">
                          <Sparkles className="mt-0.5 h-3.5 w-3.5 flex-none text-hc-orange" aria-hidden /> {t("correction.ai_note", { text: r.reasoning })}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* BARRA: Cancelar + Enviar N correções (fixa no celular, no fim do formulário no computador) */}
            <div
              className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[.07] bg-hc-bg/95 px-5 pb-[max(16px,env(safe-area-inset-bottom))] pt-4 backdrop-blur-md lg:static lg:mt-2 lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none"
              data-testid="correcao-bar"
            >
              <div className="mx-auto flex max-w-container gap-3 lg:justify-end">
                <button type="button" onClick={cancel} className="hc-press h-[60px] flex-none rounded-full border border-white/[.16] px-7 text-[17px] font-semibold" data-testid="correcao-cancel">
                  {t("correction.cancel")}
                </button>
                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={submitting || count === 0}
                  className="hc-press flex h-[60px] min-w-0 flex-1 items-center justify-center gap-2 rounded-full bg-hc-orange px-7 text-[17px] font-bold text-hc-bg transition-opacity disabled:opacity-40 lg:flex-none"
                  data-testid="correcao-send"
                >
                  {submitting && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />}
                  <span className="truncate">{submitting ? t("correction.sending") : count === 0 ? t("correction.send_zero") : t("correction.send_n", { count })}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
