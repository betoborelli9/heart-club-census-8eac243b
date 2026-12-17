/**
 * [CAMINHO]: src/components/inicio/FichaCard.tsx
 * [MÓDULO]: "Ficha do clube" no Início, logo abaixo do cartão do time (volta da faixa de informações do layout antigo, no
 * visual novo e discreta): cores, apelido, mascote, fundação, cidade, estádio e capacidade, competições, time feminino e "Corrigir".
 * "Corrigir" só aparece no clube do coração (é o único que o torcedor pode corrigir).
 */
import { Pencil } from "lucide-react";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { placeDisplay } from "@/lib/display-names";
import { cn } from "@/lib/utils";

export type FichaInfo = {
  colors: string[];
  nickname: string | null;
  mascot?: string | null;
  city: string | null;
  founded: number | null;
  stadium: string | null;
  stadiumCapacity: number | null;
  hasWomenTeam: boolean | null;
  loaded: boolean;
};

export function FichaCard({
  info,
  competitions,
  onFix,
  className,
}: {
  info: FichaInfo;
  /** Nomes das competições em andamento. */
  competitions: string[];
  /** Abrir "Corrigir dados". Só vem quando o clube em exibição é o do coração. */
  onFix?: () => void;
  className?: string;
}) {
  const { t, language } = useTranslationApp();
  if (!info.loaded) return <div className={cn("h-28 animate-pulse rounded-card bg-hc-surface", className)} data-testid="inicio-ficha-loading" />;

  const seats = info.stadiumCapacity ? t("ficha.seats", { n: info.stadiumCapacity.toLocaleString(language) }) : null;
  const items: { key: string; label: string; value: React.ReactNode; wide?: boolean }[] = [];
  if (info.nickname) items.push({ key: "apelido", label: t("ficha.nickname"), value: info.nickname });
  if (info.mascot) items.push({ key: "mascote", label: t("ficha.mascot"), value: info.mascot });
  if (info.founded) items.push({ key: "fundacao", label: t("ficha.founded"), value: info.founded });
  if (info.city) items.push({ key: "cidade", label: t("ficha.city"), value: placeDisplay(info.city) });
  if (info.hasWomenTeam != null) items.push({ key: "feminino", label: t("ficha.women"), value: t(info.hasWomenTeam ? "ficha.yes" : "ficha.no") });
  if (info.stadium || seats)
    items.push({
      key: "estadio",
      label: t("ficha.stadium"),
      wide: true,
      value: (
        <>
          {info.stadium}
          {info.stadium && seats && <span className="font-normal text-hc-muted"> · </span>}
          {seats && <span className="whitespace-nowrap font-normal text-hc-muted">{seats}</span>}
        </>
      ),
    });
  if (competitions.length)
    items.push({ key: "competicoes", label: competitions.length > 1 ? t("ficha.competitions") : t("ficha.competition"), value: competitions.join(" · "), wide: true });

  return (
    <section className={cn("rounded-card border border-white/[.07] bg-hc-surface px-5 py-4 lg:px-8 lg:py-5", className)} data-testid="inicio-ficha">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <h2 className="text-[12px] font-bold uppercase tracking-[.12em] text-hc-muted">{t("ficha.title")}</h2>
          {info.colors.length > 0 && (
            <span className="flex flex-none -space-x-1" aria-label={t("ficha.colors")} data-testid="inicio-ficha-colors">
              {info.colors.map((c, i) => (
                <span key={`${c}-${i}`} className="h-4 w-4 rounded-full ring-1 ring-white/30" style={{ background: c }} title={c.toUpperCase()} />
              ))}
            </span>
          )}
        </div>
        {onFix && (
          <button
            type="button"
            onClick={onFix}
            title={t("identity.fix_tooltip")}
            className="hc-press inline-flex h-10 flex-none items-center gap-1.5 rounded-full border border-hc-orange/40 px-4 text-[14px] font-semibold text-hc-orange-text"
            data-testid="inicio-ficha-fix"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden /> {t("ficha.fix")}
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <p className="mt-3 text-[14px] text-hc-muted">{t("ficha.empty")}</p>
      ) : (
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-white/[.06] pt-3 lg:flex lg:flex-wrap lg:gap-x-12">
          {items.map((it) => (
            <div key={it.key} className={cn("min-w-0", it.wide && "col-span-2")} data-testid={`inicio-ficha-${it.key}`}>
              <dt className="text-[12px] text-hc-muted">{it.label}</dt>
              <dd className="mt-0.5 text-[15px] font-medium leading-snug text-hc-text">{it.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
