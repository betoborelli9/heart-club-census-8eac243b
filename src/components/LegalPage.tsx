/**
 * [CAMINHO]: src/components/LegalPage.tsx
 * [MÓDULO]: Moldura única das páginas jurídicas (Termos / Privacidade), no idioma do torcedor.
 * Visual novo (03/12/2026, receita "tela nova"): voltar + título Barlow, texto num cartão com leitura confortável
 * (16 px, linhas de até ~70 caracteres) e, no computador, um índice das seções que acompanha a leitura.
 * O TEXTO jurídico não muda: vem igual de src/lib/legal-texts.ts.
 */
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { cn } from "@/lib/utils";
import { LEGAL_UI, type LegalDoc, type LegalLang } from "@/lib/legal-texts";

interface Props {
  docs: Record<LegalLang, LegalDoc>;
  otherPath: string;
  otherLabel: "seePrivacy" | "seeTerms";
}

const INDEX_LABEL: Record<LegalLang, string> = { pt: "Nesta página", en: "On this page", es: "En esta página" };

const LegalPage = ({ docs, otherPath, otherLabel }: Props) => {
  const { language } = useTranslationApp();
  const navigate = useNavigate();
  const lang: LegalLang = language === "en" || language === "es" ? language : "pt";
  const doc = docs[lang];
  const ui = LEGAL_UI[lang];
  const [current, setCurrent] = useState(0);

  // índice do computador: marca a seção que está sendo lida
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const els = doc.sections.map((_, i) => document.getElementById(`legal-${i}`)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver(
      (entries) => {
        const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (vis) setCurrent(Number((vis.target as HTMLElement).dataset.idx));
      },
      { rootMargin: "-20% 0px -65% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [doc]);

  const go = (i: number) => {
    document.getElementById(`legal-${i}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    setCurrent(i);
  };

  return (
    <div className="min-h-screen overflow-x-clip bg-hc-bg text-hc-text" data-testid="legal-page">
      <main className="mx-auto max-w-container px-5 pt-5 lg:px-8 lg:pt-14">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={() => (window.history.length > 1 ? navigate(-1) : navigate("/"))}
            className="hc-press mt-0.5 grid h-11 w-11 flex-none place-items-center rounded-full bg-hc-surface-2 lg:mt-3 lg:h-12 lg:w-12"
            aria-label={ui.back}
            data-testid="legal-back"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden />
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-[40px] font-extrabold uppercase leading-[.95] lg:text-[64px]">{doc.title}</h1>
            <p className="mt-2 text-[15px] text-hc-muted lg:text-[16px]">{doc.updated}</p>
          </div>
        </div>

        <div className="mt-6 lg:mt-10 lg:grid lg:grid-cols-[260px_minmax(0,1fr)] lg:items-start lg:gap-10">
          {/* índice (computador) */}
          <nav className="sticky top-24 hidden lg:block" aria-label={INDEX_LABEL[lang]} data-testid="legal-index">
            <p className="mb-3 px-4 text-[13px] font-semibold uppercase tracking-[.06em] text-hc-muted">{INDEX_LABEL[lang]}</p>
            <ul className="space-y-1">
              {doc.sections.map((s, i) => (
                <li key={s.h}>
                  <button
                    type="button"
                    onClick={() => go(i)}
                    aria-current={current === i ? "true" : undefined}
                    className={cn(
                      "w-full rounded-row px-4 py-2.5 text-left text-[15px] leading-snug transition-colors duration-hc-base",
                      current === i ? "bg-hc-surface-2 font-semibold text-hc-text" : "text-hc-muted hover:text-hc-text",
                    )}
                  >
                    {s.h}
                  </button>
                </li>
              ))}
            </ul>
          </nav>

          <div className="min-w-0 space-y-4">
            <article className="rounded-card-lg border border-white/[.07] bg-hc-surface p-[22px] lg:p-10" data-testid="legal-body">
              <div className="max-w-[720px] space-y-4 text-[16px] leading-[1.65] text-hc-text-2 lg:text-[17px]">
                {doc.intro?.map((p) => (
                  <p key={p}>{p}</p>
                ))}
                {doc.sections.map((s, i) => (
                  <section key={s.h} id={`legal-${i}`} data-idx={i} className="scroll-mt-28 space-y-3 pt-4 first:pt-0" data-testid="legal-section">
                    <h2 className="font-display text-[22px] font-bold uppercase leading-tight text-hc-text lg:text-[24px]">{s.h}</h2>
                    {s.ul && (
                      <ul className="space-y-2">
                        {s.ul.map((li) => (
                          <li key={li} className="flex gap-3">
                            <span className="mt-[.6em] h-1.5 w-1.5 flex-none rounded-full bg-hc-orange" aria-hidden />
                            <span>{li}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    {s.p?.map((p) => (
                      <p key={p}>{p}</p>
                    ))}
                  </section>
                ))}
              </div>
            </article>

            <Link
              to={otherPath}
              className="hc-press flex min-h-[64px] items-center justify-between gap-3 rounded-card border border-white/[.07] bg-hc-surface px-[22px] text-[16px] font-semibold hover:border-white/[.14]"
              data-testid="legal-other"
            >
              {ui[otherLabel]}
              <ChevronRight className="h-5 w-5 flex-none text-hc-muted" aria-hidden />
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
};

export default LegalPage;
