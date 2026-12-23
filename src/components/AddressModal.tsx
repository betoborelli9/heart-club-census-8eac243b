/**
 * ╔══════════════════════════════════════════════════════════════════════╗
 * ║ CAMINHO: src/components/AddressModal.tsx                              ║
 * ║ VERSÃO: WAR ROOM TERRITORY FIX V7.0 (FINAL PERSISTENCE)              ║
 * ║ STATUS: PRODUÇÃO COM TRAVA DE LOOP                                   ║
 * ╚══════════════════════════════════════════════════════════════════════╝
 */

import { cleanPlaceName } from "@/lib/cities";
import { brazilHoods, typedHoods, worldHoods } from "@/lib/hoods";
import { useEffect, useState, useCallback, useRef } from "react";
import { MapPin, Loader2, Search, Navigation, ChevronRight, Heart } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { captureIpAudit } from "@/lib/address";
import { fetchOfficialGoianiaNeighborhoodGeoJson } from "@/lib/official-neighborhoods";
import heatMapBanner from "@/assets/mapa-calor-card.svg";
import { useTranslationApp } from "@/hooks/useTranslationApp";

const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_PUBLIC_TOKEN;

// [MÓDULO 1: FILTRO ANTI-RUA - MANTIDO INTACTO]
const STREET_BLACKLIST = [
  "rua",
  "avenida",
  "av.",
  "av ",
  "alameda",
  "travessa",
  "praça",
  "rodovia",
  "nº",
  "número",
  "numero",
  "sn",
  "s/n",
];
function normalize(v: string = "") {
  return v
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}
// Entradas do cadastro oficial que NÃO são bairro: começam com símbolo ("(LOTEADO...)", "+ UMA GLEBA...") ou
// descrevem lote/gleba/área irregular/unidade militar ("11 BTC"). Bairros que começam com número ("13 de Maio") ficam.
const NOT_A_NEIGHBORHOOD = /\b(loteado|gleba|remanescente|irregular|desmembramento|btc|bgp|batalhao)\b/;
function isStreetTrash(name: string) {
  const raw = String(name || "").trim();
  if (!/^[\p{L}\p{N}]/u.test(raw)) return true; // começa com símbolo: "(…)", "+ …"
  const n = normalize(name);
  if (NOT_A_NEIGHBORHOOD.test(n)) return true;
  return STREET_BLACKLIST.some((word) => n.includes(word));
}

function isGoiania(city?: string | null) {
  return normalize(city || "") === "goiania";
}

function contextText(feature: any, prefix: string) {
  return feature?.context?.find((c: any) => String(c.id || "").startsWith(prefix))?.text || null;
}

export function toCityContext(feature: any) {
  return {
    name: feature.text,
    country: contextText(feature, "country") || "Brasil",
    state: contextText(feature, "region"),
    center: feature.center,
  };
}

async function enrichDetectedCity(input: { name?: string | null; country?: string | null; state?: string | null; center?: number[] | null }) {
  if (!input?.name) return null;
  if (input.state && input.country) return input;
  try {
    const params = input.center
      ? `format=jsonv2&addressdetails=1&lat=${input.center[1]}&lon=${input.center[0]}`
      : `format=jsonv2&addressdetails=1&limit=1&q=${encodeURIComponent(`${input.name}, ${input.country || "Brasil"}`)}`;
    const res = await fetch(`https://nominatim.openstreetmap.org/${input.center ? "reverse" : "search"}?${params}`, {
      headers: { "Accept-Language": "pt-BR,en" },
    });
    const data = await res.json();
    const item = Array.isArray(data) ? data[0] : data;
    const address = item?.address || {};
    return {
      ...input,
      name: input.name || address.city || address.town || address.municipality,
      country: input.country || address.country || "Brasil",
      state: input.state || address.state || address.region || address.province,
    };
  } catch {
    return input;
  }
}

function centerFromGeometry(geometry: any): [number, number] | null {
  const coords: number[][] = [];
  const walk = (value: any) => {
    if (!Array.isArray(value)) return;
    if (typeof value[0] === "number" && typeof value[1] === "number") {
      coords.push([value[0], value[1]]);
      return;
    }
    value.forEach(walk);
  };
  walk(geometry?.coordinates);
  if (!coords.length) return null;
  const sum = coords.reduce((acc, c) => [acc[0] + c[0], acc[1] + c[1]], [0, 0]);
  return [sum[0] / coords.length, sum[1] / coords.length];
}

// [MÓDULO 2: ENGINE TERRITORIAL OVERPASS - MANTIDO INTACTO]
export function useTerritoryEngine() {
  const searchCities = async (query: string) => {
    if (!MAPBOX_TOKEN || query.trim().length < 2) return [];
    const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(query)}.json?access_token=${MAPBOX_TOKEN}&types=place&language=pt&autocomplete=true&limit=10`;
    try {
      const res = await fetch(url);
      const data = await res.json();
      return data.features || [];
    } catch {
      return [];
    }
  };

  const searchNeighborhoods = async (query: string, cityContext: any) => {
    if (!cityContext?.name) return [];
    try {
      if (isGoiania(cityContext.name)) {
        const geojson = await fetchOfficialGoianiaNeighborhoodGeoJson().catch(() => null);
        const unique = new Map();
        const official = (geojson?.features || [])
          .map((feature: any) => {
            const name = String(feature?.properties?.official_name || feature?.properties?.name || "").trim();
            const center = centerFromGeometry(feature?.geometry) || cityContext.center;
            if (!name || !center) return null;
            return {
              id: `goiania-${normalize(name)}`,
              text: name,
              place_name: `${name}, Goiânia`,
              center,
            };
          })
          .filter(Boolean)
          .filter((item: any) => !isStreetTrash(item.text))
          .filter((item: any) => (query ? normalize(item.text).includes(normalize(query)) : true))
          .filter((item: any) => {
            const key = normalize(item.text);
            if (unique.has(key)) return false;
            unique.set(key, true);
            return true;
          })
          .sort((a: any, b: any) => a.text.localeCompare(b.text, "pt-BR"));
        if (official.length) return official; // prefeitura fora do ar: segue para a base do site
      }

      // Brasil: base própria do site; cidade sem lista e resto do mundo: OpenStreetMap ao vivo
      const known = await brazilHoods(cityContext);
      const list = known.length ? known : await worldHoods(cityContext);

      const unique = new Map();
      return list
        .filter((item: any) => item.text)
        .filter((item: any) => !isStreetTrash(item.text))
        .filter((item: any) => (query ? normalize(item.text).includes(normalize(query)) : true))
        .filter((item: any) => {
          const key = normalize(item.text);
          if (unique.has(key)) return false;
          unique.set(key, true);
          return true;
        })
        .sort((a: any, b: any) => {
          const aStarts = normalize(a.text).startsWith(normalize(query));
          const bStarts = normalize(b.text).startsWith(normalize(query));
          return aStarts && !bStarts ? -1 : !aStarts && bStarts ? 1 : a.text.localeCompare(b.text);
        })
        .slice(0, query ? 20 : 5000);
    } catch (e) {
      return [];
    }
  };
  return { searchCities, searchNeighborhoods };
}

/** Grava o território no perfil e no voto original (usado por esta janela e pela tela "Complete o seu censo"). */
export async function saveTerritory(userId: string, feature: any, city: any) {
  const longitude = feature.center?.[0] ?? city?.center?.[0] ?? null;
  const latitude = feature.center?.[1] ?? city?.center?.[1] ?? null;
  const resolvedCity = await enrichDetectedCity({ ...city, center: city?.center || feature.center });
  const cityName = resolvedCity?.name || city?.name;
  const stateName = resolvedCity?.state || city?.state || "";
  const countryName = resolvedCity?.country || city?.country || "Brasil";

  const { error } = await supabase
    .from("profiles")
    .update({
      bairro: feature.text,
      cidade: cityName,
      estado: stateName,
      pais: countryName,
      latitude,
      longitude,
      address_confirmed: true, // AQUI É O INGRESSO DA FESTA
      cidade_digitada: !!city?.typed, // digitado fora da lista: o robô confere
      bairro_digitado: !!(feature.typed && feature.text),
      local_status: city?.typed || (feature.typed && feature.text) ? "pendente" : null, // o robô conferir-local pesquisa
      local_tentativas: 0,
      local_conferido_em: null,
    })
    .eq("id", userId);

  if (error) throw error;

  await supabase
    .from("votos")
    .update({
      bairro: feature.text,
      cidade: cityName,
      estado: stateName,
      pais: countryName,
      latitude,
      longitude,
      voto_lat: latitude,
      voto_lng: longitude,
    })
    .eq("user_id", userId)
    .eq("is_original_vote", true);
}

export default function AddressModal({ open, onOpenChange, clubName, onSuccess, allowSkipBairro, bairroOnly, onSkip, onSkipBairro, noReload }: any) {
  const { toast } = useToast();
  const { t } = useTranslationApp();
  const { searchCities, searchNeighborhoods } = useTerritoryEngine();
  const [step, setStep] = useState<"detecting" | "welcome" | "location_error" | "searching_city" | "searching_bairro">("detecting");
  const [loading, setLoading] = useState(false);
  const [detectedLocation, setDetectedLocation] = useState<any>(null);
  const [selectedCity, setSelectedCity] = useState<any>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [bairrosCache, setBairrosCache] = useState<any[]>([]);
  const [loadingBairros, setLoadingBairros] = useState(false);
  const [searchingCities, setSearchingCities] = useState(false);
  const searchTimeout = useRef<any>(null);

  // [RESET DE STEP AO ABRIR — A PORTARIA AGORA É RESPONSABILIDADE DO COMPONENTE PAI]
  useEffect(() => {
    if (!open) return;
    if (bairroOnly) {
      // Modo "só o bairro": a cidade já está confirmada (vem do perfil); vai direto para digitar o bairro.
      setSelectedCity(bairroOnly);
      setSearchQuery("");
      setSuggestions([]);
      setStep("searching_bairro");
    } else {
      setStep("detecting");
    }
  }, [open]);

  useEffect(() => {
    if (step !== "searching_bairro" || !selectedCity?.name) return;
    let cancelled = false;
    setLoadingBairros(true);
    (async () => {
      const all = await searchNeighborhoods("", selectedCity);
      if (cancelled) return;
      setBairrosCache(all);
      setLoadingBairros(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [step, selectedCity?.name]);

  const handleDetection = useCallback(async () => {
    const ipAudit = await captureIpAudit();
    if (ipAudit.cidade) {
      const detected = await enrichDetectedCity({
        name: ipAudit.cidade,
        country: ipAudit.pais || "Brasil",
        state: ipAudit.estado,
        center: typeof ipAudit.lng === "number" && typeof ipAudit.lat === "number" ? [ipAudit.lng, ipAudit.lat] : null,
      });
      setDetectedLocation(detected);
      setStep("welcome");
      return;
    }

    if (!navigator.geolocation) {
      setStep("location_error");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const center = [pos.coords.longitude, pos.coords.latitude];
          const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&lat=${center[1]}&lon=${center[0]}`, {
            headers: { "Accept-Language": "pt-BR,en" },
          });
          const data = await res.json();
          const address = data?.address || {};
          const name = address.city || address.town || address.village || address.municipality || address.county;
          if (name) {
            setDetectedLocation({ name, country: address.country || "Brasil", state: address.state || address.region || address.province, center });
            setStep("welcome");
          } else {
            setStep("location_error");
          }
        } catch {
          setStep("location_error");
        }
      },
      () => setStep("location_error"),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 300000 },
    );
  }, []);

  useEffect(() => {
    if (open && !bairroOnly) handleDetection();
  }, [open, handleDetection]);

  const onTypeSearch = (val: string) => {
    setSearchQuery(val);
    if (step === "searching_bairro") {
      const q = normalize(val);
      if (!q) {
        setSuggestions([]); // lista de bairros só abre quando o torcedor começa a digitar
        return;
      }
      const show = (list: any[]) => {
        // bairro que não está na lista também vale: vai o que a pessoa digitou (sem palavrão) e o robô confere depois
        const own = q.length >= 2 && !list.some((b) => normalize(b.text) === q) ? cleanPlaceName(val) : null;
        setSuggestions([...list.slice(0, 30), ...(own ? [{ id: "digitado", text: own, place_name: t("censo.territorio_use", { name: own }), center: null, typed: true }] : [])]);
      };
      const filtered = bairrosCache.filter((b) => normalize(b.text).includes(q));
      show(filtered);
      if (searchTimeout.current) clearTimeout(searchTimeout.current);
      if (!filtered.length && q.length >= 2) {
        // a lista da cidade não tem: procura ao vivo no mundo todo
        const run = setTimeout(async () => {
          const live = await typedHoods(val, selectedCity);
          if (searchTimeout.current === run && live.length) show(live);
        }, 300);
        searchTimeout.current = run;
      }
      return;
    }
    if (step === "searching_city") {
      if (searchTimeout.current) clearTimeout(searchTimeout.current);
      if (val.trim().length < 2) {
        setSuggestions([]);
        return;
      }
      setSearchingCities(true);
      searchTimeout.current = setTimeout(async () => {
        const features = await searchCities(val);
        const items = (features || []).map((f: any) => ({
          id: f.id,
          text: f.text,
          place_name: f.place_name,
          center: f.center,
          ctx: toCityContext(f),
        }));
        setSuggestions(items);
        setSearchingCities(false);
      }, 280);
    }
  };

  useEffect(() => {
    if (step !== "searching_bairro") return;
    if (!searchQuery) setSuggestions([]);
    else onTypeSearch(searchQuery); // a lista chegou depois que a pessoa já tinha digitado
  }, [bairrosCache, step, searchQuery]);

  // Modo "só o bairro": grava APENAS o bairro (e o ponto dele no mapa); cidade/estado/país continuam como estão.
  const handleBairroOnlySave = async (feature: any) => {
    setLoading(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      const longitude = feature.center?.[0] ?? null;
      const latitude = feature.center?.[1] ?? null;
      const { error } = await supabase
        .from("profiles")
        .update({ bairro: feature.text, bairro_digitado: !!feature.typed, ...(feature.typed ? { local_status: "pendente", local_tentativas: 0, local_conferido_em: null } : {}), ...(latitude != null && longitude != null ? { latitude, longitude } : {}) })
        .eq("id", user.id);
      if (error) throw error;
      await supabase
        .from("votos")
        .update({ bairro: feature.text, ...(latitude != null && longitude != null ? { latitude, longitude, voto_lat: latitude, voto_lng: longitude } : {}) })
        .eq("user_id", user.id)
        .eq("is_original_vote", true);
      toast({
        title: t("feedback.success.territory_confirmed_title"),
        description: t("feedback.success.territory_confirmed_desc"),
      });
      onOpenChange(false);
      onSuccess?.(feature.text);
    } catch (e) {
      toast({ variant: "destructive", title: t("feedback.error.territory_save_error") });
    } finally {
      setLoading(false);
    }
  };

  // [SAVE COM FORCE RELOAD PARA QUEBRAR O LOOP]
  const handleFinalSave = async (feature: any, cityOverride?: any) => {
    const city = cityOverride ?? selectedCity;
    setLoading(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      await saveTerritory(user.id, feature, city);

      toast({
        title: t("feedback.success.territory_confirmed_title"),
        description: t("feedback.success.territory_confirmed_desc"),
      });
      onOpenChange(false);
      onSuccess?.();

      // REFRESH PARA O SISTEMA LER O BANCO NOVO E LIBERAR O DASHBOARD
      // (a tela "Complete o seu censo" usa noReload: ela mesma atualiza o perfil, sem recarregar a página)
      if (!noReload) window.location.reload();
    } catch (e) {
      toast({ variant: "destructive", title: t("feedback.error.territory_save_error") });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md border-white/10 bg-black text-white rounded-[32px] p-0 overflow-hidden shadow-[0_0_60px_rgba(255,98,0,0.25)]">
        <div className="h-32 w-full overflow-hidden border-b border-white/10">
          <img src={heatMapBanner} alt={t("entrar.map_alt")} className="h-full w-full object-cover" loading="eager" />
        </div>
        <div className="p-8 pt-6 space-y-6">
          <header className="flex flex-col items-center text-center space-y-3">
            <div className="w-16 h-16 bg-[#ff6200]/10 border border-[#ff6200]/30 rounded-2xl flex items-center justify-center">
              <Heart className="text-[#ff6200] w-8 h-8 fill-[#ff6200]/20" />
            </div>
            <h2 className="text-2xl font-black italic uppercase">
              {bairroOnly ? t("entrar.bairro_title") : t("components.address_modal.title")}
            </h2>
            <p className="text-zinc-500 text-sm italic">
              {bairroOnly ? (
                t("entrar.bairro_sub")
              ) : (
                <>
                  {t("components.address_modal.subtitle_prefix")}{" "}
                  <span className="text-[#ff6200] font-bold uppercase">{clubName}</span>
                </>
              )}
            </p>
          </header>

          {step === "welcome" && (
            <div className="space-y-6 animate-in fade-in zoom-in-95 duration-300 text-center">
              <div className="bg-zinc-900/50 border border-[#ff6200]/20 p-6 rounded-2xl">
                <p className="text-zinc-400 text-sm italic mb-1">{t("components.address_modal.detected")}</p>
                <p className="text-xl font-black uppercase italic text-white">{detectedLocation?.name}</p>
                <p className="text-[#ff6200] text-xs font-bold mt-4 italic text-center w-full block">{t("components.address_modal.live_here")}</p>
              </div>
              <div className="flex flex-col gap-3">
                <Button
                  disabled={loading}
                  onClick={() => {
                    // Quem mora na cidade detectada também informa o bairro (com a opção de pular, quando permitido).
                    if (allowSkipBairro) {
                      setSelectedCity(detectedLocation);
                      setSearchQuery("");
                      setSuggestions([]);
                      setStep("searching_bairro");
                    } else {
                      handleFinalSave({ text: null, center: null }, detectedLocation);
                    }
                  }}
                  className="bg-[#ff6200] hover:bg-[#ff8230] text-white font-black italic uppercase h-14 rounded-2xl"
                >
                  {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : t("components.address_modal.yes_live")}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    setSelectedCity(null);
                    setSearchQuery("");
                    setSuggestions([]);
                    setStep("searching_city");
                  }}
                  className="bg-transparent border-white/10 text-white hover:bg-white/5 font-black italic uppercase h-12 rounded-2xl"
                >
                  {t("components.address_modal.no_other_city")}
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => {
                    setStep("detecting");
                    setSearchQuery("");
                    setSuggestions([]);
                    handleDetection();
                  }}
                  className="text-zinc-500 hover:text-white uppercase font-bold text-xs h-12"
                >
                  {t("components.address_modal.detect_again")}
                </Button>
              </div>
            </div>
          )}

          {step === "searching_city" && (
            <div className="space-y-4 animate-in fade-in duration-300">
              <div className="relative">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-zinc-500" />
                <Input
                  autoFocus
                  placeholder={t("components.address_modal.city_placeholder")}
                  className="h-16 bg-zinc-900 border-white/10 pl-12 rounded-2xl focus:border-[#ff6200] text-lg font-bold italic"
                  value={searchQuery}
                  onChange={(e) => onTypeSearch(e.target.value)}
                />
              </div>
              <div className="max-h-[250px] overflow-y-auto space-y-2 pr-2 scrollbar-hide">
                {searchingCities && (
                  <div className="flex items-center justify-center gap-3 p-6 text-zinc-400">
                    <Loader2 className="w-4 h-4 animate-spin text-[#ff6200]" />
                    <span className="text-xs italic uppercase tracking-widest">{t("components.address_modal.searching_cities")}</span>
                  </div>
                )}
                {suggestions.map((item: any) => (
                  <button
                    key={item.id}
                    onClick={() => {
                      setSelectedCity(item.ctx || { name: item.text, country: "Brasil", center: item.center });
                      setSearchQuery("");
                      setSuggestions([]);
                      setStep("searching_bairro");
                    }}
                    className="w-full flex items-center justify-between p-4 bg-zinc-900/40 border border-white/5 hover:border-[#ff6200]/50 hover:bg-[#ff6200]/5 rounded-xl transition-all group text-left"
                  >
                    <div className="flex items-center gap-3">
                      <MapPin className="w-5 h-5 text-zinc-600 group-hover:text-[#ff6200]" />
                      <div>
                        <p className="font-black italic uppercase text-sm">{item.text}</p>
                        <p className="text-[10px] text-zinc-500 uppercase tracking-widest">{item.place_name}</p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-zinc-700" />
                  </button>
                ))}
              </div>
              <Button
                variant="ghost"
                onClick={() => setStep(detectedLocation?.name ? "welcome" : "location_error")}
                className="text-zinc-500 hover:text-white uppercase font-bold text-xs h-10 w-full"
              >
                {t("common.back")}
              </Button>
            </div>
          )}

          {step === "location_error" && (
            <div className="space-y-4 animate-in fade-in duration-300 text-center">
              <p className="text-sm text-zinc-400 italic leading-relaxed">
                {t("components.address_modal.location_error")}
              </p>
              <Button
                onClick={() => {
                  setStep("detecting");
                  handleDetection();
                }}
                className="bg-[#ff6200] hover:bg-[#ff8230] text-white font-black italic uppercase h-12 rounded-2xl w-full"
              >
                {t("components.address_modal.detect_location")}
              </Button>
              {/* Sem localização o torcedor ficava sem saída: agora pode digitar a cidade. */}
              <Button
                variant="outline"
                onClick={() => {
                  setSelectedCity(null);
                  setSearchQuery("");
                  setSuggestions([]);
                  setStep("searching_city");
                }}
                className="bg-transparent border-white/10 text-white hover:bg-white/5 font-black italic uppercase h-12 rounded-2xl w-full"
              >
                {t("components.address_modal.type_city")}
              </Button>
            </div>
          )}

          {step === "searching_bairro" && (
            <div className="space-y-4 animate-in fade-in duration-300">
              <div className="relative">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-zinc-500" />
                <Input
                  autoFocus
                  placeholder={t("components.address_modal.neighborhood_placeholder", { city: selectedCity?.name })}
                  className="h-16 bg-zinc-900 border-white/10 pl-12 rounded-2xl focus:border-[#ff6200] text-lg font-bold italic"
                  value={searchQuery}
                  onChange={(e) => onTypeSearch(e.target.value)}
                />
              </div>
              <div className="max-h-[250px] overflow-y-auto space-y-2 pr-2 scrollbar-hide">
                {suggestions.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => {
                      if (bairroOnly) handleBairroOnlySave(item);
                      else handleFinalSave(item);
                    }}
                    className="w-full flex items-center justify-between p-4 bg-zinc-900/40 border border-white/5 hover:border-[#ff6200]/50 hover:bg-[#ff6200]/5 rounded-xl transition-all group text-left"
                  >
                    <div className="flex items-center gap-3">
                      <MapPin className="w-5 h-5 text-zinc-600 group-hover:text-[#ff6200]" />
                      <div>
                        <p className="font-black italic uppercase text-sm">{item.text}</p>
                        <p className="text-[10px] text-zinc-500 uppercase tracking-widest">{item.place_name}</p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-zinc-700" />
                  </button>
                ))}
                {step === "searching_bairro" && loadingBairros && (
                  <div className="flex items-center justify-center gap-3 p-6 text-zinc-400">
                    <Loader2 className="w-4 h-4 animate-spin text-[#ff6200]" />
                    <span className="text-xs italic uppercase tracking-widest text-center">{t("components.address_modal.loading_neighborhoods")}</span>
                  </div>
                )}
              </div>
              {bairroOnly ? (
                <Button
                  variant="ghost"
                  disabled={loading}
                  onClick={() => onSkip?.()}
                  className="text-zinc-400 hover:text-white uppercase font-bold text-xs h-10 w-full"
                >
                  {t("entrar.bairro_skip")}
                </Button>
              ) : (
                allowSkipBairro && (
                  <Button
                    variant="ghost"
                    disabled={loading}
                    onClick={() => {
                      onSkipBairro?.();
                      handleFinalSave({ text: null, center: null });
                    }}
                    className="text-zinc-400 hover:text-white uppercase font-bold text-xs h-10 w-full"
                  >
                    Prefiro não informar o bairro
                  </Button>
                )
              )}
            </div>
          )}

          <p className="text-center text-[11px] text-zinc-500">🔒 {t("entrar.map_privacy")}</p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
