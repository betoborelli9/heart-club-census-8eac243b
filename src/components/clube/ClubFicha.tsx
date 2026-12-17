/**
 * [CAMINHO]: src/components/clube/ClubFicha.tsx
 * [MÓDULO]: "FICHA DO CLUBE" da Página do clube (mockup aprovado, tela 06): cores, apelido, mascote, fundação, cidade, estádio e
 * capacidade, competição (todas as competições ativas, como a faixa antiga do Início), time feminino e "Corrigir" (tela 10,
 * só na página do clube do coração: o torcedor não corrige o clube dos outros).
 * Nenhum dado da faixa de informações antiga (ClubIdentityCard) falta aqui. Só leitura (clubes_cache).
 */
import { Link } from "react-router-dom";
import { CalendarDays, Home, MapPin, Palette, PawPrint, Pencil, Star, Trophy, Users } from "lucide-react";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { countryDisplayName, placeDisplay } from "@/lib/display-names";

export type FichaRow = {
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
  estadio_capacidade: number | null;
  tem_feminino: boolean | null;
};

const HEX6 = /^#?[0-9a-fA-F]{6}$/;
export const fichaColors = (r: FichaRow | null) =>
  [r?.cor_primaria, r?.cor_secundaria, r?.cor_terciaria, r?.cor_quarta]
    .map((c) => (c && HEX6.test(c.trim()) ? (c.trim().startsWith("#") ? c.trim() : `#${c.trim()}`) : null))
    .filter((c): c is string => !!c);

/** Cidade como no resto do app ("Goiânia, GO"); fora do Brasil, com o país em português. */
export function fichaCity(r: FichaRow | null): string {
  if (!r?.cidade && !r?.pais) return "";
  const city = placeDisplay(r?.cidade);
  const country = r?.pais ? countryDisplayName(r.pais) : "";
  if (!city) return country;
  if (!country || country === "Brasil" || city.includes(country)) return city;
  return `${city}, ${country}`;
}

export default function ClubFicha({ row, loading, competitions, canFix = false }: { row: FichaRow | null; loading: boolean; competitions: string[]; canFix?: boolean }) {
  const { t, language } = useTranslationApp();
  if (loading) return <div className="h-[420px] animate-pulse rounded-card-lg bg-hc-surface" data-testid="ficha-loading" />;

  const colors = fichaColors(row);
  const city = fichaCity(row);
  const items: { key: string; icon: typeof Palette; label: string; value: React.ReactNode }[] = [];
  if (colors.length)
    items.push({
      key: "cores",
      icon: Palette,
      label: t("ficha.colors"),
      value: (
        <span className="flex gap-2" data-testid="ficha-colors">
          {colors.map((c, i) => (
            <span key={`${c}-${i}`} className="h-7 w-7 rounded-full ring-1 ring-white/25" style={{ background: c }} title={c.toUpperCase()} />
          ))}
        </span>
      ),
    });
  if (row?.apelido) items.push({ key: "apelido", icon: Star, label: t("ficha.nickname"), value: row.apelido });
  if (row?.mascote) items.push({ key: "mascote", icon: PawPrint, label: t("ficha.mascot"), value: row.mascote });
  if (row?.fundado) items.push({ key: "fundacao", icon: CalendarDays, label: t("ficha.founded"), value: String(row.fundado) });
  if (city) items.push({ key: "cidade", icon: MapPin, label: t("ficha.city"), value: city });
  if (row?.estadio_nome)
    items.push({
      key: "estadio",
      icon: Home,
      label: t("ficha.stadium"),
      value: (
        <>
          <span className="block">{row.estadio_nome}</span>
          {row.estadio_capacidade ? (
            <span className="block text-[14px] font-normal text-hc-muted">{t("ficha.seats", { n: row.estadio_capacidade.toLocaleString(language) })}</span>
          ) : null}
        </>
      ),
    });
  if (competitions.length)
    items.push({
      key: "competicao",
      icon: Trophy,
      label: competitions.length > 1 ? t("ficha.competitions") : t("ficha.competition"),
      value: (
        <>
          {competitions.map((c) => (
            <span key={c} className="block">
              {c}
            </span>
          ))}
        </>
      ),
    });
  if (row && row.tem_feminino != null) items.push({ key: "feminino", icon: Users, label: t("ficha.women"), value: row.tem_feminino ? t("ficha.yes") : t("ficha.no") });

  return (
    <section className="rounded-card-lg border border-white/[.07] bg-hc-surface p-5 lg:p-7" data-testid="club-ficha">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className="font-display text-[26px] font-extrabold uppercase lg:text-[30px]">{t("ficha.title")}</h2>
        {canFix && (
          <Link to="/correcao" className="flex items-center gap-1.5 text-[16px] font-semibold text-hc-orange-text" data-testid="ficha-fix">
            <Pencil className="h-4 w-4" aria-hidden /> {t("ficha.fix")}
          </Link>
        )}
      </div>
      {items.length === 0 ? (
        <p className="py-4 text-[15px] text-hc-muted">{t("ficha.empty")}</p>
      ) : (
        <ul>
          {items.map(({ key, icon: Icon, label, value }) => (
            <li key={key} className="flex items-center gap-3 border-b border-white/[.07] py-3.5 last:border-0" data-testid={`ficha-${key}`}>
              <span className="grid h-10 w-10 flex-none place-items-center rounded-full bg-hc-surface-2 text-hc-orange-text">
                <Icon className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden />
              </span>
              <span className="flex-1 text-[16px] text-hc-muted">{label}</span>
              <span className="max-w-[60%] text-right text-[16px] font-semibold text-hc-text">{value}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
