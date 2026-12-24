/**
 * [CAMINHO]: src/components/censo/TerritoryQuestion.tsx
 * [MÓDULO]: Pergunta "onde você mora" do censo, inteira no próprio cartão (sem janela por cima e sem botão a mais):
 * "Você mora em Goiânia?" → Sim: pede o bairro. Não (ou cidade não detectada): campo para digitar a cidade → bairro.
 * A cidade achada é gravada ao abrir (a confirmar) e de vez quando o torcedor responde; o bairro pode ficar em branco. Nome que não está na lista também vale:
 * a última linha da lista é sempre o que a pessoa digitou, então ninguém trava aqui.
 */
import { useEffect, useRef, useState } from "react";
import { Loader2, MapPin } from "lucide-react";
import { saveTerritory, useTerritoryEngine } from "@/components/AddressModal";
import StepHead from "@/components/censo/StepHead";
import { useToast } from "@/hooks/use-toast";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { detectCityByIp } from "@/lib/address";
import { cleanPlaceName, loadBrazilCities, searchBrazil, worldOptions, type City, type CityOption } from "@/lib/cities";
import { typedHoods } from "@/lib/hoods";
import { saveProbableCity } from "@/lib/probable-city";
import { searchKey } from "@/lib/search-key";

type Hood = { id: string; text: string; detail?: string; center: number[] | null; typed?: boolean };

const YES = "hc-press h-12 whitespace-nowrap rounded-full bg-hc-orange text-[16px] font-bold text-hc-on-orange";
const NO = "hc-press h-12 whitespace-nowrap rounded-full border border-white/[.16] text-[16px] font-bold";
const GHOST = "hc-press mt-2 h-11 w-full rounded-full text-[15px] font-semibold text-hc-text-2";
const OPTION = "flex min-h-12 w-full items-center justify-between gap-3 px-4 py-2.5 text-left";

type Props = {
  label: string;
  userId: string;
  /** cidade já confirmada antes (quem tocou em Voltar): pergunta por ela, não pela detectada */
  confirmed: City | null;
  onDone: () => void | Promise<void>;
};

export default function TerritoryQuestion({ label, userId, confirmed, onDone }: Props) {
  const { t } = useTranslationApp();
  const { toast } = useToast();
  const { searchCities, searchNeighborhoods } = useTerritoryEngine();
  const [step, setStep] = useState<"detecting" | "ask" | "city" | "hood">(confirmed ? "ask" : "detecting");
  const [asked, setAsked] = useState<City | null>(confirmed); // a cidade do "Você mora em X?"
  const [city, setCity] = useState<City | null>(confirmed);
  const [query, setQuery] = useState("");
  const [cities, setCities] = useState<CityOption[]>([]);
  const [hoods, setHoods] = useState<Hood[]>([]);
  const [liveHoods, setLiveHoods] = useState<Hood[]>([]);
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);
  const citySave = useRef<Promise<boolean>>(Promise.resolve(false));
  const found = useRef<Promise<unknown>>(Promise.resolve()); // gravação da cidade achada; a resposta do torcedor vem sempre depois dela

  useEffect(() => {
    if (confirmed) return;
    let alive = true;
    void detectCityByIp().then((d) => {
      if (!alive) return;
      found.current = saveProbableCity(userId, d);
      if (!d?.cidade) return setStep("city");
      setAsked({ name: d.cidade, country: d.pais || "Brasil", state: d.estado, center: d.lng != null && d.lat != null ? [d.lng, d.lat] : null });
      setStep("ask");
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // sugestões de cidade: as do Brasil (IBGE) aparecem na hora; as do exterior chegam 300 ms depois de parar de digitar
  useEffect(() => {
    if (step !== "city") return;
    void loadBrazilCities(); // já deixa a base pronta enquanto a pessoa começa a digitar
    if (searchKey(query).length < 2) {
      setCities([]);
      setSearching(false);
      return;
    }
    let alive = true;
    setSearching(true);
    const brazil = searchBrazil(query, asked?.state);
    void brazil.then((l) => alive && setCities(l));
    const timer = setTimeout(async () => {
      const [br, features] = await Promise.all([brazil, searchCities(query).catch(() => [])]);
      const loaded = (await loadBrazilCities()).length > 0;
      if (!alive) return;
      // achou a cidade exata no Brasil: no máximo 2 do exterior, para a lista ficar curta
      const exact = br.some((o) => searchKey(o.city.name) === searchKey(query));
      setCities([...br, ...worldOptions(features, !loaded, exact ? 2 : 4)]);
      setSearching(false);
    }, 300);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, query]);

  // sugestões de bairro: ajudam quando existem, mas a tela nunca espera por elas
  useEffect(() => {
    if (step !== "hood" || !city) return;
    let alive = true;
    setHoods([]);
    void searchNeighborhoods("", city).then((l: Hood[]) => alive && setHoods(l), () => undefined);
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, city]);

  // a lista da cidade não tem o que foi digitado: procura ao vivo, 300 ms depois de parar de digitar
  useEffect(() => {
    setLiveHoods([]);
    const typed = searchKey(query);
    if (step !== "hood" || !city || typed.length < 2 || hoods.some((h) => searchKey(h.text).includes(typed))) return;
    let alive = true;
    const timer = setTimeout(() => void typedHoods(query, city).then((l) => alive && setLiveHoods(l), () => undefined), 300);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [step, city, query, hoods]);

  const save = (hood: { text: string | null; center: number[] | null; typed?: boolean }, where: City) =>
    saveTerritory(userId, hood, where).then(
      () => true,
      (e) => {
        console.error("[CENSO] território não salvou", e);
        return false;
      },
    );

  const go = (next: typeof step) => {
    setQuery("");
    setCities([]);
    setStep(next);
  };

  const confirmCity = (where: City) => {
    // mesma cidade já gravada: não regrava (apagaria o bairro que a pessoa já tinha informado)
    const same = !!confirmed && confirmed.name === where.name && confirmed.state === where.state;
    citySave.current = same ? Promise.resolve(true) : found.current.then(() => save({ text: null, center: null }, where));
    setCity(where);
    go("hood");
  };

  const finish = async (hood: Hood | null) => {
    if (saving || !city) return;
    setSaving(true);
    const citySaved = await citySave.current;
    const ok = !hood && citySaved ? true : await save(hood ?? { text: null, center: null }, city);
    if (ok) await onDone();
    else toast({ variant: "destructive", title: t("censo.error") });
    setSaving(false);
  };

  const q = searchKey(query);
  const hoodList = step === "hood" && q ? [...hoods, ...liveHoods].filter((h) => searchKey(h.text).includes(q)).sort((a, b) => Number(searchKey(b.text).startsWith(q)) - Number(searchKey(a.text).startsWith(q))).slice(0, 6) : [];
  // "usar o que digitei": some só quando a lista já tem exatamente esse nome
  const free = q.length >= 2 ? cleanPlaceName(query) : null;
  const known = step === "city" ? cities.some((o) => searchKey(o.city.name) === q || searchKey(o.label) === q) : hoodList.some((h) => searchKey(h.text) === q);
  const freeText = free && !known ? free : null;
  const pickFree = () => {
    if (!freeText) return;
    if (step === "city") confirmCity({ name: freeText, country: asked?.country || "Brasil", state: null, center: null, typed: true });
    else void finish({ id: "digitado", text: freeText, center: null, typed: true });
  };
  const onEnter = () => {
    if (saving) return;
    if (step === "city") {
      if (searching) return; // a lista ainda está chegando
      const first = cities.find((o) => searchKey(o.city.name) === q || searchKey(o.label) === q);
      return first ? confirmCity(first.city) : cities.length === 0 ? pickFree() : undefined;
    }
    const first = hoodList.find((h) => searchKey(h.text) === q);
    return first ? void finish(first) : hoodList.length === 0 ? pickFree() : undefined;
  };

  const title = step === "ask" ? t("censo.territorio_ask", { city: asked?.name }) : step === "hood" ? t("censo.territorio_hood") : step === "city" ? t("censo.territorio_city") : t("censo.territorio_title");
  const onBack = saving ? undefined : step === "hood" ? () => go(asked && city === asked ? "ask" : "city") : step === "city" && asked ? () => go("ask") : undefined;

  return (
    <>
      <StepHead label={label} icon={MapPin} title={title} why={step === "hood" ? t("censo.territorio_hood_in", { city: city?.name }) : t("censo.territorio_why")} onBack={onBack} />

      {step === "detecting" && (
        <p className="mt-4 flex h-12 items-center gap-2.5 text-[15px] text-hc-text-3"><Loader2 className="h-4 w-4 animate-spin text-hc-orange" aria-hidden /> {t("censo.territorio_detecting")}</p>
      )}

      {step === "ask" && asked && (
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button type="button" onClick={() => confirmCity(asked)} className={YES} data-testid="censo-moro-sim">{t("censo.territorio_yes")}</button>
          <button type="button" onClick={() => go("city")} className={NO} data-testid="censo-moro-nao">{t("censo.territorio_no")}</button>
        </div>
      )}

      {(step === "city" || step === "hood") && (
        <>
          <input
            key={step}
            autoFocus
            autoComplete="off"
            enterKeyHint="done"
            maxLength={60}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && onEnter()}
            disabled={saving}
            placeholder={t(step === "city" ? "censo.territorio_city_ph" : "censo.territorio_hood_ph")}
            aria-label={title}
            className="mt-4 h-12 w-full rounded-field border border-white/[.12] bg-hc-bg px-4 text-[16px] text-hc-text outline-none placeholder:text-hc-muted focus:border-hc-orange"
            data-testid={step === "city" ? "censo-cidade" : "censo-bairro"}
          />
          {(cities.length > 0 || hoodList.length > 0 || freeText) && (
            <ul className="mt-2 divide-y divide-white/[.07] overflow-hidden rounded-field border border-white/[.12]">
              {step === "city" && cities.map((o) => (
                <li key={o.id}>
                  <button type="button" onClick={() => confirmCity(o.city)} className={OPTION} data-testid="censo-opcao">
                    <span className="text-[16px] font-semibold leading-snug">
                      {o.label}
                      {o.detail && <span className="block text-[13px] font-normal text-hc-muted">{o.detail}</span>}
                    </span>
                  </button>
                </li>
              ))}
              {hoodList.map((h) => (
                <li key={h.id}>
                  <button type="button" disabled={saving} onClick={() => void finish(h)} className={OPTION} data-testid="censo-opcao"><span className="text-[16px] font-semibold leading-snug">{h.text}{h.detail && <span className="block text-[13px] font-normal text-hc-muted">{h.detail}</span>}</span></button>
                </li>
              ))}
              {freeText && (
                <li>
                  <button type="button" disabled={saving} onClick={pickFree} className={`${OPTION} text-[16px] font-semibold text-hc-text-2`} data-testid="censo-usar-digitado">{t("censo.territorio_use", { name: freeText })}</button>
                </li>
              )}
            </ul>
          )}
        </>
      )}

      {/* a cidade não tem "Pular": é o dado principal do censo. Só o bairro é opcional. */}
      {step === "hood" && (
        <button type="button" onClick={() => void finish(null)} disabled={saving} className={GHOST} data-testid="censo-sem-bairro">{t("censo.territorio_hood_skip")}</button>
      )}
    </>
  );
}
