/**
 * [CAMINHO]: src/components/inicio/InicioHero.tsx
 * [MÓDULO]: Hero do clube do coração no Início (mockup aprovado, tela 04): fundo na cor do time com as 3 listras (regra do dono),
 * pílula "♥ CLUBE DO CORAÇÃO", escudo num círculo branco, nome grande,
 * "Apelido · Cidade, UF · desde Ano · Estádio · capacidade · Time feminino: Sim/Não" (dados do cadastro),
 * 2 números (votos no censo e posição no ranking global), "Corrigir dados" (só no clube do coração) e "Perfil do clube".
 * Regra do dono: até o censo passar de 10.000 votos o torcedor não vê a QUANTIDADE de votos; no lugar, a posição no Brasil.
 * Enquanto o cadastro do clube carrega, aparece um esqueleto (nunca cinza com "O manto está chegando…").
 */
import { cn } from "@/lib/utils";
import { Heart, Loader2, Pencil } from "lucide-react";
import { TeamStripes } from "@/components/TeamHeroBanner";
import { ClubLogo } from "@/components/ClubLogo";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { clubDisplayName } from "@/lib/display-names";
import { ordinalPt, percentText } from "@/lib/vote-visibility";
import { crestPlateBg, type TeamPalette } from "@/lib/team-palette";

export type HeroStat = { value: string; label: string; testId: string };

export function InicioHero({
  clubName,
  palette,
  crest,
  details,
  stats,
  loaded,
  onProfile,
  onFix,
  profileBusy,
  sympathy = false,
}: {
  clubName: string;
  palette: TeamPalette;
  crest: string | null;
  details: string[];
  stats: HeroStat[];
  loaded: boolean;
  onProfile: () => void;
  /** Abrir "Corrigir dados" (/correcao). Só vem quando o clube em exibição é o do coração do torcedor. */
  onFix?: () => void;
  profileBusy?: boolean;
  /** true quando o torcedor tocou numa simpatia em "Seus clubes": o selo diz "Simpatia" em vez de "Clube do coração". */
  sympathy?: boolean;
}) {
  const { t } = useTranslationApp();
  if (!loaded) {
    return <div className="h-[294px] animate-pulse rounded-hero bg-hc-surface lg:h-[536px]" data-testid="inicio-hero-skeleton" aria-busy="true" />;
  }
  const name = clubDisplayName(clubName);
  const soft = palette.onPrimary === "#FFFFFF" || palette.onPrimary.toLowerCase() === "#ffffff" ? "rgba(0,0,0,.25)" : "rgba(255,255,255,.35)";
  return (
    <section
      className="hc-press relative overflow-hidden rounded-hero p-[22px] lg:p-11"
      style={{ backgroundColor: palette.primary, color: palette.onPrimary }}
      data-testid="inicio-hero"
    >
      <TeamStripes palette={palette} testId="inicio-hero-stripes" className="lg:h-full lg:w-[58%]" />
      {/* o cartão inteiro abre a Página do clube (celular e computador). Botão invisível por cima de tudo, por baixo do
          conteúdo, que deixa o toque passar (pointer-events-none): um alvo só, acessível por teclado e leitor de tela */}
      <button
        type="button"
        onClick={onProfile}
        aria-label={`${t("inicio.club_profile")}: ${name}`}
        className="absolute inset-0 z-[5] rounded-hero focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-white"
        data-testid="inicio-hero-open"
      />
      <div className="pointer-events-none relative z-10 flex h-full flex-col">
        <div className="flex items-start justify-between gap-3">
          <span className="inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-[13px] font-bold uppercase tracking-[.08em] lg:px-[18px] lg:py-2.5 lg:text-sm" style={{ background: soft }}>
            <Heart className={cn("h-3 w-3", !sympathy && "fill-current")} aria-hidden /> {sympathy ? t("inicio.sympathy") : t("inicio.heart_pill")}
          </span>
          <span className="grid h-[72px] w-[72px] flex-none place-items-center rounded-full shadow-crest lg:absolute lg:right-[52px] lg:top-[46px] lg:h-[164px] lg:w-[164px]" style={{ background: crestPlateBg(palette) }} data-testid="inicio-hero-crest">
            <span className="lg:hidden">
              <ClubLogo src={crest ?? undefined} alt={name} clubName={clubName} size="md" />
            </span>
            <span className="hidden lg:block">
              <ClubLogo src={crest ?? undefined} alt={name} clubName={clubName} size="xl" className="!h-[104px] !w-[104px]" />
            </span>
          </span>
        </div>
        <h2 className={cn("mt-5 font-display font-extrabold uppercase leading-[.9] [overflow-wrap:break-word] lg:mt-[84px] lg:max-w-[62%]", nameSize(longestWord(name)))} data-testid="inicio-hero-name">
          {name}
        </h2>
        {details.length > 0 && <p className="mt-2 text-[15px] opacity-90 lg:max-w-[62%] lg:text-[17px]" data-testid="inicio-hero-details">{details.join(" · ")}</p>}
        <div className="mt-[18px] flex flex-wrap items-end justify-between gap-3 lg:mt-6">
          <div className="grid flex-1 grid-cols-2 gap-2.5 lg:flex lg:flex-none">
            {stats.map((s) => (
              <div key={s.testId} className="rounded-[18px] px-[18px] py-3.5 lg:min-w-[146px]" style={{ background: soft }} data-testid={s.testId}>
                <div className="font-display text-[30px] font-extrabold leading-none lg:text-[36px]">{s.value}</div>
                <div className="mt-1 text-[13px] opacity-90 lg:text-sm">{s.label}</div>
              </div>
            ))}
          </div>
          <div className="flex flex-none items-center gap-2">
            {onFix && (
              <button
                type="button"
                onClick={onFix}
                title={t("identity.fix_tooltip")}
                className="hc-press pointer-events-auto inline-flex h-11 items-center gap-2 rounded-full border px-4 text-sm font-bold lg:h-12 lg:px-[22px] lg:text-base"
                style={{ borderColor: `${palette.onPrimary}66` }}
                data-testid="inicio-hero-fix"
              >
                <Pencil className="h-4 w-4" aria-hidden />
                {t("inicio.fix_data")}
              </button>
            )}
            <button
              type="button"
              onClick={onProfile}
              tabIndex={-1}
              className="hc-press pointer-events-auto hidden h-12 items-center gap-2 rounded-full bg-white px-[22px] text-base font-bold text-[#0B0B0C] shadow-[0_8px_24px_rgba(0,0,0,.22)] lg:inline-flex"
              data-testid="inicio-hero-profile"
            >
              {profileBusy && <Loader2 className="h-4 w-4 animate-spin" />}
              {t("inicio.club_profile")}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Os 2 números do hero conforme a regra de visibilidade do dono (número de votos só quando liberado; senão a fatia em %). */
/** Maior palavra do nome: é ela que não pode quebrar no meio ("PALMEIRA / S"). */
export function longestWord(name: string): number {
  return Math.max(0, ...name.split(/\s+/).map((w) => w.length));
}

/** Tamanho do nome do clube pelo comprimento da maior palavra, para caber inteira na linha (celular e computador). */
export function nameSize(len: number): string {
  if (len <= 6) return "text-[54px] lg:text-[92px]";
  if (len <= 8) return "text-[50px] lg:text-[80px]";
  if (len <= 10) return "text-[44px] lg:text-[68px]";
  if (len <= 12) return "text-[38px] lg:text-[58px]";
  return "text-[32px] lg:text-[48px]";
}

export function heroStats(opts: {
  t: (k: string, o?: any) => string;
  showNumbers: boolean;
  votes: number | null;
  total: number;
  rankGlobal: number | null;
}): HeroStat[] {
  const { t, showNumbers, votes, total, rankGlobal } = opts;
  const out: HeroStat[] = [];
  if (showNumbers && votes != null) {
    out.push({ value: votes.toLocaleString("pt-BR"), label: t(votes === 1 ? "inicio.votes_census_one" : "inicio.votes_census"), testId: "inicio-stat-votes" });
  } else {
    const pct = percentText(votes ?? 0, total);
    if (pct) out.push({ value: pct, label: t("inicio.share_census"), testId: "inicio-stat-share" });
  }
  if (rankGlobal) out.push({ value: ordinalPt(rankGlobal), label: t("inicio.rank_global"), testId: "inicio-stat-global" });
  return out;
}
