/**
 * [CAMINHO]: src/pages/CompletarPerfil.tsx
 * [MÓDULO]: "Complete o seu censo" (/completar-perfil) — depois do voto e das simpatias, com SÓ o que falta para aquele torcedor.
 * 5 etapas de 20% cada: onde mora, nascimento + gênero, profissão, escolaridade e, por último e opcional, o WhatsApp.
 * Uma pergunta por vez, com o porquê e com "Voltar". A barra sobe só depois de responder ou pular; 100% só no fim.
 * Cada resposta é gravada na hora (sair no meio não perde nada) e só a cidade não pode ser pulada. Nada aqui mexe no voto.
 * No teste do Master nada vai para o banco, nem a medição.
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Briefcase, Cake, ChevronDown, GraduationCap, Loader2, MapPin, MessageCircle, ShieldCheck, type LucideIcon } from "lucide-react";
import TerritoryQuestion from "@/components/censo/TerritoryQuestion";
import JobQuestion, { jobValue, type JobAnswer } from "@/components/censo/JobQuestion";
import StepHead from "@/components/censo/StepHead";
import { CensusBar } from "@/components/dashboard/CensusInviteCard";
import { useUser } from "@/contexts/UserContext";
import { useViewedClubOptional } from "@/contexts/ViewedClubContext";
import { COUNTRY_DIALS, getCountryDials, type CountryDial } from "@/data/country-dials";
import { useToast } from "@/hooks/use-toast";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { clubDisplayName } from "@/lib/display-names";
import { isMasterEmail } from "@/lib/master";
import { formatPhoneByCountry, isValidPhoneByCountry } from "@/lib/phone";
import { trackCensus } from "@/lib/census-funnel";
import { CENSUS_ALL_STEPS, CENSUS_STEPS, EDUCATION_LEVELS, censusStatus, markCensusSeen, stepsPercent, type CensusStepId as StepId } from "@/lib/profile-completion";
import { getSimClub } from "@/lib/sim-fan";
import logo from "@/assets/logo-384.png";

type NavState = { club?: { name: string } } | null;

const ICONS: Record<StepId, LucideIcon> = { territorio: MapPin, nascimento_genero: Cake, profissao: Briefcase, escolaridade: GraduationCap, whatsapp: MessageCircle };
const GENDERS = [
  { value: "masculino", key: "voting.male" },
  { value: "feminino", key: "voting.female" },
  { value: "outros", key: "voting.other" },
];
const MIN_YEAR = 1920;
const validYear = (y: string) => /^\d{4}$/.test(y) && Number(y) >= MIN_YEAR && Number(y) <= new Date().getFullYear();
const PRIMARY = "hc-press flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-hc-orange px-6 text-[16px] font-bold text-hc-on-orange disabled:opacity-40";
const FIELD = "h-12 rounded-field border border-white/[.12] bg-hc-bg px-4 text-[16px] text-hc-text outline-none placeholder:text-hc-muted focus:border-hc-orange";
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
  const [pos, setPos] = useState(0); // etapa atual dentro de `asked`; responder ou pular avança, Voltar recua
  const [answered, setAnswered] = useState<StepId[]>([]);
  const [saving, setSaving] = useState(false);
  const [year, setYear] = useState("");
  const [gender, setGender] = useState("");
  const [job, setJob] = useState<JobAnswer>({ picked: null, other: "" });
  const dials = useMemo(() => getCountryDials(language), [language]);
  const [country, setCountry] = useState<CountryDial>(() => COUNTRY_DIALS.find((c) => c.code === "BR") ?? COUNTRY_DIALS[0]);
  const [phone, setPhone] = useState("");
  // As perguntas desta visita são as que faltavam ao chegar; a lista não muda enquanto a pessoa responde.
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

  const current = asked?.[pos] ?? null;
  useEffect(() => {
    if (asked && !simActive) trackCensus(current ?? "fim", "viu");
  }, [asked, current, simActive]);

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

  const next = () => setPos((p) => p + 1);
  const skip = (s: StepId) => {
    if (!simActive) trackCensus(s, "pulou");
    next();
  };
  const answer = (s: StepId) => {
    setAnswered((l) => [...l, s]);
    if (!simActive) trackCensus(s, "respondeu");
    next();
  };
  const save = async (s: StepId, data: Parameters<typeof updateProfile>[0]) => {
    if (saving) return;
    setSaving(true);
    const { error } = await updateProfile(data).catch((e: unknown) => ({ error: e }));
    setSaving(false);
    if (error) {
      console.error("[CENSO] não salvou", error);
      toast({ variant: "destructive", title: t("censo.error") });
      return;
    }
    answer(s);
  };

  const actions = (s: StepId, onSave: () => void, enabled: boolean, label = t("censo.save")) => (
    <div className="mt-4 flex gap-2">
      <button type="button" onClick={onSave} disabled={!enabled || saving} className={PRIMARY} data-testid={`censo-salvar-${s}`}>
        {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} {label}
      </button>
      <button type="button" onClick={() => skip(s)} disabled={saving} className={GHOST} data-testid={`censo-pular-${s}`}>{t("censo.skip")}</button>
    </div>
  );

  // 5 menos o que ainda falta passar: etapa respondida em outra visita já conta; Voltar recua a barra junto
  const percent = stepsPercent(CENSUS_ALL_STEPS.length - asked.length + pos);
  const percentText = t("censo.steps_percent", { percent });
  const stepLabel = current ? t("censo.step", { n: CENSUS_ALL_STEPS.indexOf(current) + 1, total: CENSUS_ALL_STEPS.length }) + (current === "whatsapp" ? ` • ${t("censo.optional")}` : "") : "";
  const yearWrong = year.length === 4 && !validYear(year);

  const fields: Record<StepId, () => ReactNode> = {
    territorio: () => (
      <TerritoryQuestion
        label={stepLabel}
        userId={user?.id ?? ""}
        confirmed={profile.address_confirmed && profile.cidade ? { name: profile.cidade, state: profile.estado, country: profile.pais || "Brasil", center: profile.longitude != null && profile.latitude != null ? [profile.longitude, profile.latitude] : null } : null}
        onDone={async () => {
          await refreshProfile().catch(() => {});
          answer("territorio");
        }}
      />
    ),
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
        <input
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={4}
          autoComplete="bday-year"
          value={year}
          onChange={(e) => setYear(e.target.value.replace(/\D/g, "").slice(0, 4))}
          placeholder={t("censo.year_ph")}
          aria-label={t("censo.year")}
          aria-invalid={yearWrong}
          className={`${FIELD} mt-2 w-full`}
          data-testid="censo-ano"
        />
        {yearWrong && <p className="mt-2 text-[14px] text-hc-orange-text" role="alert" data-testid="censo-ano-aviso">{t("censo.year_check", { min: MIN_YEAR, max: new Date().getFullYear() })}</p>}
        {actions("nascimento_genero", () => void save("nascimento_genero", { data_nascimento: profile.data_nascimento?.startsWith(year) ? profile.data_nascimento : `${year}-01-01`, genero: gender }), validYear(year) && !!gender)}
      </>
    ),
    profissao: () => (
      <>
        <JobQuestion value={job} onChange={setJob} />
        {actions("profissao", () => void save("profissao", { profissao: jobValue(job) }), !!jobValue(job))}
      </>
    ),
    escolaridade: () => (
      <>
        <div className="mt-4 grid grid-cols-2 gap-2">
          {EDUCATION_LEVELS.map((level) => (
            <button
              key={level}
              type="button"
              disabled={saving}
              onClick={() => void save("escolaridade", { escolaridade: level })}
              className={`hc-press flex h-[52px] items-center justify-center rounded-field border px-2 text-center text-[15px] font-semibold leading-tight disabled:opacity-60 ${profile.escolaridade === level ? "border-hc-orange bg-hc-orange/15" : "border-white/[.12] bg-hc-bg"}`}
              data-testid={`censo-esc-${level}`}
            >
              {t(`censo.esc_${level}`)}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => skip("escolaridade")} disabled={saving} className={`${GHOST} mt-2 w-full`} data-testid="censo-pular-escolaridade">{t("censo.skip")}</button>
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
            className={`${FIELD} min-w-0 flex-1`}
            data-testid="censo-telefone"
          />
        </div>
        {actions("whatsapp", () => void save("whatsapp", { telefone: `${country.dial}${phone.replace(/\D/g, "")}` }), isValidPhoneByCountry(phone, country))}
      </>
    ),
  };

  const complete = CENSUS_STEPS.every((s) => status.done[s] || answered.includes(s));
  // "Censo completo!" só no fim e só com as respostas de verdade; pulou alguma: o convite continua no Início
  const phase = current === "whatsapp" ? "last" : current ? null : complete ? "done" : "partial";
  const text = (k: "title" | "sub") => t(phase ? `censo.${phase}_${k}` : `censo.${k}`, { club });

  return (
    <div className="min-h-screen bg-hc-bg text-hc-text" data-testid="completar-perfil">
      <header className="mx-auto flex max-w-[620px] items-center justify-between px-5 pt-4">
        <img src={logo} alt="Heart Club" className="h-12 w-12 object-contain mix-blend-screen" />
        {/* a cidade é obrigatória: nesta etapa não há "Agora não" (as outras têm) */}
        {current !== "territorio" && (
          <button type="button" onClick={goHome} className="py-3 text-[15px] font-semibold text-hc-orange-text" data-testid="censo-sair">
            {t(current ? "censo.later" : "censo.go_home")}
          </button>
        )}
      </header>

      <main className="mx-auto max-w-[620px] px-5 pb-12 pt-3">
        <h1 className="font-display text-[38px] font-extrabold uppercase leading-[.95] lg:text-[52px]">
          {text("title")}
        </h1>
        <p className="mt-2 text-base text-hc-text-3">{text("sub")}</p>

        <div className="mt-5">
          <p className="mb-2 text-[15px] font-bold" data-testid="censo-percent" aria-live="polite">{percentText}</p>
          <CensusBar percent={percent} label={percentText} />
        </div>

        {/* uma pergunta por vez: ao salvar ou pular, a próxima entra no lugar */}
        {current && (
          <section key={current} className="mt-6 animate-in rounded-card-lg border border-hc-orange/50 bg-hc-surface p-5 duration-300 fade-in slide-in-from-right-8 motion-reduce:animate-none" data-testid={`censo-${current}`}>
            {/* o território desenha o próprio topo: "Você mora em X?" → "Qual o seu bairro?" */}
            {current !== "territorio" && (
              <StepHead
                label={stepLabel}
                icon={ICONS[current]}
                title={t(`censo.${current}_title`)}
                why={t(`censo.${current}_why`)}
                onBack={pos > 0 && !saving ? () => setPos(pos - 1) : undefined}
              />
            )}
            {fields[current]()}
          </section>
        )}

        {!current && (
          <div className="mt-5 grid gap-2.5 sm:grid-cols-2" data-testid="censo-fim">
            {(status.done.territorio || answered.includes("territorio")) && (
              <button type="button" onClick={() => navigate("/mapa-calor")} className={PRIMARY}>{t("censo.open_map")}</button>
            )}
            {complete ? (
              <button type="button" onClick={() => navigate("/embaixador")} className="hc-press h-12 rounded-full border border-white/[.16] px-6 text-[16px] font-bold">{t("censo.open_amb")}</button>
            ) : (
              <button type="button" onClick={goHome} className="hc-press h-12 rounded-full border border-white/[.16] px-6 text-[16px] font-bold">{t("censo.go_home")}</button>
            )}
          </div>
        )}

        <p className="mt-5 flex items-start gap-2.5 text-[14px] leading-snug text-hc-text-3">
          <ShieldCheck className="mt-0.5 h-[18px] w-[18px] flex-none text-hc-orange" aria-hidden /> {t(current === "territorio" ? "censo.privacy_city" : "censo.privacy")}
        </p>
      </main>
    </div>
  );
}
