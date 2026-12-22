/**
 * [CAMINHO]: src/pages/CompletarPerfil.tsx
 * [MÓDULO]: "Complete o seu censo" (/completar-perfil) — tela única, depois do voto e das simpatias, com SÓ o que falta para
 * aquele torcedor: onde mora, nascimento + gênero, profissão e, por último e opcional, o WhatsApp.
 * Uma pergunta depois da outra (nunca uma lista), com o porquê de cada dado. Cada resposta é gravada na hora (sair no meio não perde nada).
 * Tudo pode ser pulado: os Termos dizem que são perguntas opcionais e o voto já está gravado. Nada aqui mexe no voto.
 * O território usa a mesma janela do Mapa de Calor (AddressModal). No teste do Master nada vai para o banco.
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Briefcase, Cake, ChevronDown, Loader2, MapPin, MessageCircle, ShieldCheck, type LucideIcon } from "lucide-react";
import AddressModal from "@/components/AddressModal";
import ProfessionAutocomplete from "@/components/ProfessionAutocomplete";
import YearCombobox from "@/components/YearCombobox";
import { CensusBar } from "@/components/dashboard/CensusInviteCard";
import { useUser } from "@/contexts/UserContext";
import { useViewedClubOptional } from "@/contexts/ViewedClubContext";
import { COUNTRY_DIALS, getCountryDials, type CountryDial } from "@/data/country-dials";
import { useToast } from "@/hooks/use-toast";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { clubDisplayName } from "@/lib/display-names";
import { isMasterEmail } from "@/lib/master";
import { formatPhoneByCountry, isValidPhoneByCountry } from "@/lib/phone";
import { CENSUS_STEPS, censusStatus, markCensusSeen, type CensusStep } from "@/lib/profile-completion";
import { getSimClub } from "@/lib/sim-fan";
import logo from "@/assets/logo-384.png";

type StepId = CensusStep | "whatsapp";
type NavState = { club?: { name: string } } | null;

const ICONS: Record<StepId, LucideIcon> = { territorio: MapPin, nascimento_genero: Cake, profissao: Briefcase, whatsapp: MessageCircle };
const GENDERS = [
  { value: "masculino", key: "voting.male" },
  { value: "feminino", key: "voting.female" },
  { value: "outros", key: "voting.other" },
];
const PRIMARY = "hc-press flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-hc-orange px-6 text-[16px] font-bold text-hc-on-orange disabled:opacity-40";
const GHOST = "hc-press h-12 rounded-full px-5 text-[15px] font-semibold text-hc-text-2";

export default function CompletarPerfil() {
  const navigate = useNavigate();
  const location = useLocation();
  const { t, language } = useTranslationApp();
  const { toast } = useToast();
  const { user, profile, hasVoted, isAuthReady, isLoading, isAuthenticated, simActive, refreshProfile, updateProfile } = useUser();
  const viewed = useViewedClubOptional();
  const navClub = (location.state as NavState)?.club?.name ?? null; // veio direto do voto
  const heart = navClub ?? (simActive ? getSimClub() : null) ?? viewed?.heartClubName ?? null;
  const club = clubDisplayName(heart) || "Heart Club";

  const status = censusStatus(profile);
  const [skipped, setSkipped] = useState<StepId[]>([]);
  const [saving, setSaving] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [year, setYear] = useState("");
  const [gender, setGender] = useState("");
  const [job, setJob] = useState("");
  const dials = useMemo(() => getCountryDials(language), [language]);
  const [country, setCountry] = useState<CountryDial>(() => COUNTRY_DIALS.find((c) => c.code === "BR") ?? COUNTRY_DIALS[0]);
  const [phone, setPhone] = useState("");
  // As perguntas desta visita são as que faltavam ao chegar: ao responder, viram "feito" em vez de sumir da tela.
  const [asked, setAsked] = useState<StepId[] | null>(null);

  const goHome = () => navigate("/dashboard", { replace: true });

  useEffect(() => {
    if (!isAuthReady || isLoading) return;
    if (!isAuthenticated) return void navigate("/entrar", { replace: true });
    if (!simActive && isMasterEmail(user?.email)) return void navigate("/dashboard", { replace: true });
    if (!simActive && !hasVoted && !navClub) navigate("/entrar", { replace: true });
  }, [isAuthReady, isLoading, isAuthenticated, simActive, user?.email, hasVoted, navClub, navigate]);

  useEffect(() => {
    if (user?.id && !simActive) markCensusSeen(user.id);
  }, [user?.id, simActive]);

  useEffect(() => {
    if (asked || !profile) return;
    const s = censusStatus(profile);
    setAsked([...s.missing, ...(s.hasPhone ? [] : (["whatsapp"] as StepId[]))]);
    // o que já foi respondido antes aparece preenchido (ex.: tem o ano, falta o gênero)
    if (profile.data_nascimento) setYear(String(profile.data_nascimento).slice(0, 4));
    if (profile.genero) setGender(profile.genero);
  }, [asked, profile]);

  if (!isAuthReady || isLoading || !profile || !asked) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-hc-bg">
        <Loader2 className="h-8 w-8 animate-spin text-hc-orange" />
        {/* perfil não carregou (internet ruim): o torcedor nunca fica preso aqui */}
        {isAuthReady && !isLoading && (
          <button type="button" onClick={goHome} className={GHOST} data-testid="censo-sair">{t("censo.later")}</button>
        )}
      </div>
    );
  }

  const isDone = (s: StepId) => (s === "whatsapp" ? status.hasPhone : status.done[s]);
  const current = asked.find((s) => !isDone(s) && !skipped.includes(s)) ?? null;

  const skip = (s: StepId) => {
    setSkipped((l) => (l.includes(s) ? l : [...l, s]));
  };
  const save = async (data: Parameters<typeof updateProfile>[0]) => {
    if (saving) return;
    setSaving(true);
    const { error } = await updateProfile(data).catch((e: unknown) => ({ error: e }));
    setSaving(false);
    if (error) {
      console.error("[CENSO] não salvou", error);
      toast({ variant: "destructive", title: t("censo.error") });
    }
  };

  const actions = (s: StepId, onSave: () => void, enabled: boolean, label = t("censo.save")) => (
    <div className="mt-4 flex gap-2">
      <button type="button" onClick={onSave} disabled={!enabled || saving} className={PRIMARY} data-testid={`censo-salvar-${s}`}>
        {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} {label}
      </button>
      <button type="button" onClick={() => skip(s)} disabled={saving} className={GHOST} data-testid={`censo-pular-${s}`}>{t("censo.skip")}</button>
    </div>
  );

  const fields: Record<StepId, () => ReactNode> = {
    territorio: () => actions("territorio", () => setMapOpen(true), true, t("censo.territorio_cta")),
    nascimento_genero: () => (
      <>
        <div className="mt-4 grid grid-cols-3 gap-2" role="radiogroup" aria-label={t("censo.gender")}>
          {GENDERS.map((g) => (
            <button
              key={g.value}
              type="button"
              role="radio"
              aria-checked={gender === g.value}
              onClick={() => setGender(g.value)}
              className={`hc-press h-12 rounded-field border text-[15px] font-semibold ${gender === g.value ? "border-hc-orange bg-hc-orange/15 text-hc-text" : "border-white/[.12] bg-hc-bg text-hc-text-2"}`}
            >
              {t(g.key)}
            </button>
          ))}
        </div>
        <YearCombobox value={year} onChange={setYear} placeholder={t("censo.year")} className="mt-2" />
        {actions("nascimento_genero", () => void save({ data_nascimento: profile.data_nascimento?.startsWith(year) ? profile.data_nascimento : `${year}-01-01`, genero: gender }), !!year && !!gender)}
      </>
    ),
    profissao: () => (
      <>
        <div className="mt-4"><ProfessionAutocomplete value={job} onChange={setJob} placeholder={t("censo.profissao_placeholder")} /></div>
        {actions("profissao", () => void save({ profissao: job.trim() }), job.trim().length >= 2)}
      </>
    ),
    whatsapp: () => (
      <>
        <div className="mt-4 flex gap-2">
          <div className="relative flex h-12 flex-none items-center gap-1.5 rounded-field border border-white/[.12] bg-hc-bg px-3 text-[15px] focus-within:border-hc-orange">
            <span>{country.flag} {country.dial}</span>
            <ChevronDown className="h-4 w-4 text-hc-muted" aria-hidden />
          <select
            value={country.code}
            onChange={(e) => {
              const c = dials.find((x) => x.code === e.target.value);
              if (c) {
                setCountry(c);
                setPhone("");
              }
            }}
            aria-label={t("ambassador_page.wa_country")}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          >
            {dials.map((c) => <option key={c.code} value={c.code}>{c.flag} {c.dial} {c.name}</option>)}
          </select>
          </div>
          <input
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            aria-label="WhatsApp"
            placeholder={country.code === "BR" ? "(00) 00000-0000" : ""}
            value={phone}
            onChange={(e) => setPhone(formatPhoneByCountry(e.target.value, country))}
            className="h-12 min-w-0 flex-1 rounded-field border border-white/[.12] bg-hc-bg px-3 text-[16px] text-hc-text outline-none placeholder:text-hc-muted focus:border-hc-orange"
            data-testid="censo-telefone"
          />
        </div>
        {actions("whatsapp", () => void save({ telefone: `${country.dial}${phone.replace(/\D/g, "")}` }), isValidPhoneByCountry(phone, country))}
      </>
    ),
  };

  const Icon = current ? ICONS[current] : null;
  const ended = !current && !status.complete; // pulou alguma: o convite continua no Início
  const percentText = t("censo.percent", { percent: status.percent });

  return (
    <div className="min-h-screen bg-hc-bg text-hc-text" data-testid="completar-perfil">
      <header className="mx-auto flex max-w-[620px] items-center justify-between px-5 pt-4">
        <img src={logo} alt="Heart Club" className="h-12 w-12 object-contain mix-blend-screen" />
        <button type="button" onClick={goHome} className="py-3 text-[15px] font-semibold text-hc-orange-text" data-testid="censo-sair">
          {status.complete ? t("censo.go_home") : t("censo.later")}
        </button>
      </header>

      <main className="mx-auto max-w-[620px] px-5 pb-12 pt-3">
        <h1 className="font-display text-[38px] font-extrabold uppercase leading-[.95] lg:text-[52px]">
          {t(status.complete ? "censo.done_title" : ended ? "censo.partial_title" : "censo.title")}
        </h1>
        <p className="mt-2 text-base text-hc-text-3">{t(status.complete ? "censo.done_sub" : ended ? "censo.partial_sub" : "censo.sub", { club })}</p>

        <div className="mt-5">
          <p className="mb-2 text-[15px] font-bold" data-testid="censo-percent" aria-live="polite">{percentText}</p>
          <CensusBar percent={status.percent} label={percentText} />
        </div>

        {/* uma pergunta por vez: ao salvar ou pular, a próxima entra no lugar */}
        {current && (
          <section key={current} className="mt-6 animate-in rounded-card-lg border border-hc-orange/50 bg-hc-surface p-5 duration-300 fade-in slide-in-from-right-8 motion-reduce:animate-none" data-testid={`censo-${current}`}>
            <p className="text-[13px] font-semibold text-hc-muted" data-testid="censo-passo">
              {t("censo.step", { n: asked.indexOf(current) + 1, total: asked.length })}
              {current === "whatsapp" && ` · ${t("censo.optional")}`}
            </p>
            <div className="mt-3 flex items-center gap-3">
              <span className="grid h-11 w-11 flex-none place-items-center rounded-full bg-hc-surface-2 text-hc-orange">{Icon && <Icon className="h-5 w-5" aria-hidden />}</span>
              <h2 className="min-w-0 flex-1 font-display text-[25px] font-bold uppercase leading-tight">{t(`censo.${current}_title`)}</h2>
            </div>
            <p className="mt-3 text-[15px] leading-snug text-hc-text-2">{t(`censo.${current}_why`, { club })}</p>
            {fields[current]()}
          </section>
        )}

        {!current && (
          <div className="mt-5 grid gap-2.5 sm:grid-cols-2" data-testid="censo-fim">
            {status.done.territorio && (
              <button type="button" onClick={() => navigate("/mapa-calor")} className={PRIMARY}>{t("censo.open_map")}</button>
            )}
            {status.complete ? (
              <button type="button" onClick={() => navigate("/embaixador")} className="hc-press h-12 rounded-full border border-white/[.16] px-6 text-[16px] font-bold">{t("censo.open_amb")}</button>
            ) : (
              <button type="button" onClick={goHome} className="hc-press h-12 rounded-full border border-white/[.16] px-6 text-[16px] font-bold">{t("censo.go_home")}</button>
            )}
          </div>
        )}

        <p className="mt-5 flex items-start gap-2.5 text-[14px] leading-snug text-hc-text-3">
          <ShieldCheck className="mt-0.5 h-[18px] w-[18px] flex-none text-hc-orange" aria-hidden /> {t("censo.privacy")}
        </p>
      </main>

      <AddressModal
        open={mapOpen}
        onOpenChange={setMapOpen}
        clubName={club}
        allowSkipBairro
        noReload
        onSuccess={() => void refreshProfile().catch(() => {})}
      />
    </div>
  );
}
