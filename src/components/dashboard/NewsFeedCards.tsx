/**
 * [CAMINHO]: src/components/dashboard/NewsFeedCards.tsx
 * [MÓDULO]: RADAR DE NOTÍCIAS — LISTA MINIMALISTA (SEM LOGOS EXTERNAS + DEDUPLICAÇÃO POR ASSUNTO)
 *
 * REGRAS RÍGIDAS:
 *  - PROIBIDO renderizar qualquer <img/> de fontes externas (Google, GE, UOL, etc.)
 *  - Deduplicação compara os primeiros 40 caracteres do título — mantém a notícia MAIS RECENTE.
 *  - Layout: Ícone Link + Fonte (destaque) + Título (itálico/negrito) + Tempo atrás.
 */
import { useEffect, useState } from "react";
import { Zap, Loader2, ExternalLink, Clock, Newspaper } from "lucide-react";
import { TeamStripes } from "@/components/TeamHeroBanner";
import { crestPlateBg, type TeamPalette } from "@/lib/team-palette";
import { supabase } from "@/integrations/supabase/client";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { ClubLogo } from "@/components/ClubLogo";

interface NewsItem {
  title: string;
  link: string;
  source: string;
  pubDate?: string;
  time?: string;
  /** outras fontes que deram o MESMO assunto (o servidor já juntou numa notícia só) */
  alsoIn?: string[];
}

interface ClubMeta {
  apiId: string | null;
  cidade: string | null;
  pais: string | null;
  nomeCurto: string | null;
}

interface Props {
  teamName: string | null;
  primaryColor?: string;
  clubMeta?: ClubMeta | null;
  /** visual novo do Painel: "cards" = 3 cartões (manchete, fonte, hora) com a cor do time no lugar da foto */
  variant?: "list" | "cards" | "full" | "hc";
  limit?: number;
  crest?: string | null;
  nickname?: string | null;
  bgColor?: string;
  fgColor?: string;
  onSeeAll?: () => void;
  /** paleta do time: as 3 listras no cartão de destaque da página Notícias (regra do dono) */
  stripes?: TeamPalette | null;
}

export default function NewsFeedCards({ teamName, primaryColor = "#ff6200", clubMeta, variant = "list", limit = 3, crest, nickname, bgColor, fgColor = "#ffffff", onSeeAll, stripes }: Props) {
  const { t } = useTranslationApp();
  const [news, setNews] = useState<NewsItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [windowDays, setWindowDays] = useState(2);

  const timeAgo = (d?: string) => {
    if (!d) return "";
    const tt = new Date(d).getTime();
    if (isNaN(tt)) return "";
    const diff = Date.now() - tt;
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return t("news.time_now");
    if (mins < 60) return t("news.time_minutes_short", { count: mins });
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return t("news.time_hours_short", { count: hrs });
    return t("news.time_days_short", { count: Math.floor(hrs / 24) });
  };

  useEffect(() => {
    let cancelled = false;
    const fetchNews = async () => {
      if (!teamName) return;
      setLoading(true);
      try {
        const { data } = await supabase.functions.invoke("club-news", {
          body: {
            clubName: teamName,
            apiId: clubMeta?.apiId ?? null,
            cidade: clubMeta?.cidade ?? null,
            pais: clubMeta?.pais ?? null,
            nomeCurto: clubMeta?.nomeCurto ?? null,
          },
        });
        const raw: NewsItem[] = Array.isArray(data) ? data : data?.data || [];
        // Clube grande: 48 h. Clube pequeno / em baixa: o servidor amplia para 7 ou 30 dias (imprensa local) e informa aqui.
        const wd = Number(Array.isArray(data) ? 2 : data?.windowDays);
        const days = wd === 7 || wd === 30 ? wd : 2;

        // FILTRO DE VALIDADE (janela do servidor + anti-zumbi):
        // - descarta tudo publicado antes da janela (48 h por padrão)
        // - itens sem pubDate são descartados (não dá pra garantir frescor)
        // - "onde assistir", "escalação", "provável", "pré-jogo", "ao vivo",
        //   "tempo real" só valem se publicados nas últimas 24h.
        const now = Date.now();
        const MAX_AGE = days * 24 * 60 * 60 * 1000;
        const H24 = 24 * 60 * 60 * 1000;
        const PRE_MATCH_RX = /(onde\s+assistir|escala[cç][aã]o|escala[cç][oõ]es|prov[aá]vel|pr[eé][- ]?jogo|ao\s+vivo|tempo\s+real|minuto\s+a\s+minuto)/i;
        const fresh = raw.filter((item) => {
          const t = item.pubDate ? new Date(item.pubDate).getTime() : NaN;
          if (isNaN(t)) return false;
          const age = now - t;
          if (age > MAX_AGE) return false;
          if (PRE_MATCH_RX.test(item.title || "") && age > H24) return false;
          return true;
        });

        // ORDENA por data (mais recente primeiro) — base para a deduplicação
        const sorted = [...fresh].sort((a, b) => {
          const ta = a.pubDate ? new Date(a.pubDate).getTime() : 0;
          const tb = b.pubDate ? new Date(b.pubDate).getTime() : 0;
          return tb - ta;
        });

        // DEDUPLICAÇÃO: compara primeiros 40 caracteres do título normalizado.
        const seen = new Set<string>();
        const unique: NewsItem[] = [];
        for (const item of sorted) {
          const key = (item.title || "")
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[^a-z0-9 ]/g, "")
            .trim()
            .slice(0, 40);
          if (!key || seen.has(key)) continue;
          seen.add(key);
          unique.push(item);
        }

        if (!cancelled) {
          setNews(unique.slice(0, 10));
          setWindowDays(days);
        }
      } catch {
        if (!cancelled) setNews([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetchNews();
    return () => {
      cancelled = true;
    };
  }, [teamName, clubMeta?.apiId, clubMeta?.cidade, clubMeta?.pais]);

  // Página Notícias (visual novo, receita "tela nova"): 1 notícia em destaque (cartão na cor do time, com as 3 listras e o escudo)
  // e a lista embaixo; no computador o destaque fica à esquerda e as 3 seguintes à direita. Só título, fonte e link: nada de
  // texto nem foto das matérias (direitos autorais).
  if (variant === "full") {
    const [first, ...rest] = news.slice(0, limit);
    const side = rest.slice(0, 3);
    const more = rest.slice(3);
    const when = (i: NewsItem) => i.time || timeAgo(i.pubDate);
    const meta = (item: NewsItem) => (
      <>
        <span className="truncate">{item.source}</span>
        {when(item) && <span className="flex-none">· {when(item)}</span>}
        {Array.isArray(item.alsoIn) && item.alsoIn.length > 0 && <span className="flex-none">· {t("news.also_in", { count: item.alsoIn.length })}</span>}
      </>
    );
    const row = (item: NewsItem, i: number) => (
      <li key={i} className="hc-reveal" style={{ ["--i" as any]: i }}>
        <a
          href={item.link}
          target="_blank"
          rel="noopener noreferrer"
          className="hc-press flex h-full items-start gap-3 rounded-card border border-white/[.07] bg-hc-surface p-[18px] transition-colors hover:border-white/[.14] lg:p-6"
          data-testid="news-row"
        >
          <div className="min-w-0 flex-1">
            <h3 className="line-clamp-3 text-[17px] font-semibold normal-case leading-snug text-hc-text [font-family:var(--font-body)] lg:text-[18px]">{item.title}</h3>
            <p className="mt-2 flex min-w-0 items-center gap-1.5 text-[14px] text-hc-muted">{meta(item)}</p>
          </div>
          <ExternalLink className="mt-1 h-4 w-4 flex-none text-hc-faint" aria-hidden />
        </a>
      </li>
    );
    return (
      <section data-testid="news-full">
        {loading ? (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-6" aria-busy="true" data-testid="news-loading">
            <div className="hc-skeleton h-[300px] rounded-card-lg lg:h-[440px]" />
            <div className="space-y-3">
              {[0, 1, 2].map((k) => (
                <div key={k} className="hc-skeleton h-[104px] rounded-card lg:h-[136px]" />
              ))}
            </div>
          </div>
        ) : !first ? (
          <div className="flex flex-col items-center rounded-card-lg border border-white/[.07] bg-hc-surface px-6 py-12 text-center" data-testid="news-empty">
            <span className="grid h-14 w-14 place-items-center rounded-full bg-hc-surface-2 text-hc-orange">
              <Newspaper className="h-6 w-6" aria-hidden />
            </span>
            <p className="mt-4 max-w-sm text-[16px] text-hc-muted">{t("news.empty_48h")}</p>
          </div>
        ) : (
          <>
            {windowDays > 2 && <p className="mb-3 text-[13px] font-semibold uppercase tracking-[.06em] text-hc-muted">{t("news.local_window", { count: windowDays })}</p>}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-6">
              <a
                href={first.link}
                target="_blank"
                rel="noopener noreferrer"
                className="hc-press hc-reveal relative flex min-h-[300px] flex-col overflow-hidden rounded-card-lg p-[22px] lg:min-h-[440px] lg:p-9"
                style={{ backgroundColor: bgColor || primaryColor, color: fgColor }}
                data-testid="news-featured"
              >
                {stripes && <TeamStripes palette={stripes} testId="news-featured-stripes" className="h-[70%] w-[46%]" />}
                <div className="relative z-10 flex items-center gap-3">
                  <span className="grid h-14 w-14 flex-none place-items-center rounded-full shadow-crest lg:h-16 lg:w-16" style={{ background: stripes ? crestPlateBg(stripes) : "#FFFFFF" }}>
                    <ClubLogo src={crest ?? undefined} alt={teamName || ""} clubName={teamName || undefined} className="!h-[72%] !w-[72%] object-contain" />
                  </span>
                  <span className="rounded-full px-3 py-1.5 text-[12px] font-bold uppercase tracking-[.08em]" style={{ background: "rgba(0,0,0,.22)" }}>
                    {t("noticias.featured")}
                  </span>
                </div>
                <h2 className="relative z-10 mt-auto max-w-[92%] pt-10 text-[24px] font-bold normal-case leading-[1.2] [font-family:var(--font-body)] lg:max-w-[86%] lg:text-[32px]">{first.title}</h2>
                <p className="relative z-10 mt-3 flex min-w-0 max-w-[70%] items-center gap-1.5 text-[15px] opacity-90">{meta(first)}</p>
              </a>
              {side.length > 0 && <ul className="grid grid-cols-1 gap-3 lg:auto-rows-fr lg:gap-4">{side.map(row)}</ul>}
            </div>
            {more.length > 0 && <ul className="mt-3 grid grid-cols-1 gap-3 lg:mt-6 lg:grid-cols-2 lg:gap-4">{more.map((it, k) => row(it, k + 3))}</ul>}
          </>
        )}
      </section>
    );
  }

  // Início (design novo, tela 04): "NOTÍCIAS DO <APELIDO>" — 3 manchetes (título 16 px, fonte · tempo), "Ver todas" e a nota
  // "Só fontes oficiais". No celular cada notícia é um cartão; no computador, linhas dentro de um cartão.
  if (variant === "hc") {
    const items = news.slice(0, limit);
    const when = (i: NewsItem) => i.time || timeAgo(i.pubDate);
    const title = t("inicio.news_of", { club: nickname || teamName || "" });
    const seeAll = onSeeAll ? (
      <button type="button" onClick={onSeeAll} className="text-[15px] font-semibold text-hc-orange-text lg:text-[17px]" data-testid="news-see-all">
        {t("inicio.see_all")}
      </button>
    ) : null;
    const body = loading ? (
      <div className="flex h-32 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-hc-orange" />
      </div>
    ) : !items.length ? (
      <p className="py-6 text-sm text-hc-muted" data-testid="news-empty">{t("inicio.news_empty")}</p>
    ) : (
      <ul className="space-y-3 lg:space-y-0">
        {items.map((item, i) => (
          <li key={i} className="lg:border-b lg:border-white/[.07]">
            <a href={item.link} target="_blank" rel="noopener noreferrer" className="block rounded-card border border-white/[.07] bg-hc-surface p-[18px] lg:rounded-none lg:border-0 lg:bg-transparent lg:px-0 lg:py-5" data-testid="news-row">
              <h3 className="line-clamp-3 text-[17px] font-semibold normal-case leading-snug [font-family:var(--font-body)] lg:text-[19px]">{item.title}</h3>
              <p className="mt-2 truncate text-[14px] text-hc-muted lg:text-[16px]">
                {item.source}
                {when(item) && <> · {when(item)}</>}
              </p>
            </a>
          </li>
        ))}
      </ul>
    );
    return (
      <section data-testid="news-hc">
        <div className="mb-3 flex items-center justify-between lg:hidden">
          <h2 className="font-display text-[26px] font-bold uppercase">{title}</h2>
          {seeAll}
        </div>
        <div className="lg:h-full lg:rounded-card-lg lg:border lg:border-white/[.07] lg:bg-hc-surface lg:p-8">
          <div className="mb-1 hidden items-center justify-between gap-3 lg:flex">
            <h2 className="font-display text-[30px] font-bold uppercase">{title}</h2>
            {seeAll}
          </div>
          {body}
          <p className="mt-3 px-1 text-[13px] text-hc-faint lg:mt-6 lg:px-0 lg:text-[15px]">{t("inicio.news_sources")}</p>
        </div>
      </section>
    );
  }

  if (variant === "cards") {
    const shownNews = news.slice(0, limit);
    return (
      <section className="rounded-[28px] border border-white/10 bg-zinc-950 p-4" data-testid="news-cards">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-black uppercase">📰 {t("painel.news_title", { club: nickname || teamName || "" })}</h2>
          {onSeeAll && (
            <button onClick={onSeeAll} className="text-base font-semibold" style={{ color: "#FF5500" }} data-testid="news-see-all">
              {t("painel.see_all")} ›
            </button>
          )}
        </div>
        {loading ? (
          <div className="flex h-24 items-center justify-center">
            <Loader2 className="h-5 w-5 animate-spin" style={{ color: primaryColor }} />
          </div>
        ) : shownNews.length === 0 ? (
          <p className="py-4 text-center text-sm italic text-white/45">{t("news.empty_48h")}</p>
        ) : (
          <div className="space-y-2.5">
            {shownNews.map((item, i) => (
              <a
                key={i}
                href={item.link}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-stretch gap-3 rounded-2xl border border-white/10 bg-black/50 p-2.5 active:scale-[0.99]"
                data-testid="news-card"
              >
                {/* no lugar da foto: fundo na cor do time com o escudo (nada de foto de terceiros) */}
                <span className="flex h-[76px] w-[76px] shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: bgColor || primaryColor, color: fgColor }}>
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white">
                    <ClubLogo src={crest ?? undefined} alt={teamName || ""} clubName={teamName || undefined} size="sm" />
                  </span>
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="line-clamp-3 text-[15px] font-bold leading-snug text-white">{item.title}</h3>
                  <p className="mt-1 truncate text-xs text-white/55">
                    {item.source}
                    {(item.pubDate || item.time) && <> · {item.time || timeAgo(item.pubDate)}</>}
                    {Array.isArray(item.alsoIn) && item.alsoIn.length > 0 && <> · {t("news.also_in", { count: item.alsoIn.length })}</>}
                  </p>
                </div>
              </a>
            ))}
          </div>
        )}
      </section>
    );
  }

  return (
    <section className="p-4 space-y-4">
      {/* CABEÇALHO HEART CLUB */}
      <header className="flex items-center justify-between border-b border-white/5 pb-3">
        <div className="flex items-center gap-2">
          <Zap className="w-4 h-4" style={{ color: primaryColor }} />
          <h2 className="text-[11px] font-black uppercase italic tracking-widest text-white/70">
            {t("news.radar_label")} {teamName}
          </h2>
        </div>
        <span className="text-[9px] font-black text-white/30 uppercase tracking-tighter italic">
          {t("news.official_links")}
        </span>
      </header>

      {loading ? (
        <div className="h-32 flex items-center justify-center">
          <Loader2 className="w-5 h-5 animate-spin" style={{ color: primaryColor }} />
        </div>
      ) : news.length === 0 ? (
        <p className="text-[10px] text-white/40 italic py-6 text-center uppercase font-black">
          {t("news.empty_48h")}
        </p>
      ) : (
        <ul className="flex flex-col">
          {windowDays > 2 && (
            <li className="px-2 pb-2 text-[8px] text-white/30 uppercase font-black italic tracking-wider">
              {t("news.local_window", { count: windowDays })}
            </li>
          )}
          {news.map((item, i) => (
            <li key={i}>
              <a
                href={item.link}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex items-start gap-3 py-3 border-b border-white/[0.04] hover:bg-white/[0.02] transition-all px-2"
              >
                <ExternalLink className="w-3.5 h-3.5 mt-1 flex-shrink-0 text-white/20 group-hover:text-[color:var(--news-accent)] transition-colors"
                  style={{ ['--news-accent' as any]: primaryColor }}
                />
                <div className="flex-1 min-w-0">
                  <h3 className="text-[10.5px] font-bold italic text-white/85 group-hover:text-white leading-snug transition-colors line-clamp-2 uppercase">
                    {item.title}
                  </h3>
                  <div className="flex items-center gap-2 mt-1.5">
                    <span
                      className="text-[9px] font-black uppercase italic tracking-wider"
                      style={{ color: primaryColor }}
                    >
                      {item.source}
                    </span>
                    {(item.pubDate || item.time) && (
                      <span className="flex items-center gap-1 text-[8px] text-white/30 uppercase font-bold">
                        <Clock className="w-2.5 h-2.5" />
                        {item.time || timeAgo(item.pubDate)}
                      </span>
                    )}
                    {Array.isArray(item.alsoIn) && item.alsoIn.length > 0 && (
                      <span
                        className="text-[8px] text-white/30 uppercase font-bold"
                        title={item.alsoIn.join(", ")}
                      >
                        {t("news.also_in", { count: item.alsoIn.length })}
                      </span>
                    )}
                  </div>
                </div>
              </a>
            </li>
          ))}
        </ul>
      )}

      <p className="text-[8px] text-center text-white/15 uppercase font-black italic pt-1">
        {t("news.data_sources")}
      </p>
    </section>
  );
}
