/**
 * [CAMINHO]: src/components/censo/JobQuestion.tsx
 * [MÓDULO]: Campo da profissão no censo: digita, escolhe na lista (cada uma com a sua área). Só "Outra" abre texto livre.
 */
import { useState } from "react";
import { Check } from "lucide-react";
import { searchProfessions, type Profession } from "@/data/profession-areas";
import { useTranslationApp } from "@/hooks/useTranslationApp";

export type JobAnswer = { picked: string | null; other: string };
/** O que vai ser gravado; null = ainda não dá para salvar. */
export const jobValue = (j: JobAnswer) => {
  const v = (j.picked === "Outra" ? j.other : j.picked || "").replace(/\s+/g, " ").trim();
  return v.length >= 2 ? v : null;
};

const FIELD = "h-12 w-full rounded-field border border-white/[.12] bg-hc-bg px-4 text-[16px] text-hc-text outline-none placeholder:text-hc-muted focus:border-hc-orange";
const QUICK: Profession[] = [{ name: "Estudante", area: "Estudante" }, { name: "Aposentado(a)", area: "Aposentado" }];

export default function JobQuestion({ value, onChange }: { value: JobAnswer; onChange: (v: JobAnswer) => void }) {
  const { t } = useTranslationApp();
  const [query, setQuery] = useState(value.picked && value.picked !== "Outra" ? value.picked : "");
  const typing = !value.picked;
  const typed = query.trim().length >= 2;
  const list = typed ? searchProfessions(query) : QUICK;

  const pick = (name: string) => {
    onChange({ picked: name, other: name === "Outra" ? value.other || (typed ? query.trim() : "") : "" });
    setQuery(name === "Outra" ? "" : name);
  };

  return (
    <div className="mt-4">
      <div className="relative">
        <input
          value={value.picked === "Outra" ? t("censo.profissao_other") : query}
          onChange={(e) => {
            const v = e.target.value;
            const other = t("censo.profissao_other");
            // saindo de "Outra": fica só o que a pessoa digitou agora, sem perder a primeira letra
            setQuery(value.picked === "Outra" ? (other.startsWith(v) ? "" : v.replace(other, "")) : v);
            onChange({ picked: null, other: "" });
          }}
          onFocus={(e) => value.picked && e.target.select()}
          autoComplete="off"
          placeholder={t("censo.profissao_placeholder")}
          aria-label={t("censo.profissao_title")}
          className={`${FIELD} ${value.picked ? "border-hc-orange pr-11" : ""}`}
          data-testid="censo-profissao-busca"
        />
        {value.picked && <Check className="absolute right-4 top-3.5 h-5 w-5 text-hc-orange" aria-hidden />}
      </div>

      {typing && (
        <ul className="mt-2 divide-y divide-white/[.07] overflow-hidden rounded-field border border-white/[.12]">
          {list.map((p) => (
            <li key={p.name}>
              <button type="button" onClick={() => pick(p.name)} className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-2.5 text-left" data-testid="censo-profissao-opcao">
                <span className="text-[16px] font-semibold">{p.name}</span>
                {!QUICK.some((x) => x.name === p.name) && <span className="flex-none text-[13px] text-hc-muted">{p.area}</span>}
              </button>
            </li>
          ))}
          <li>
            <button type="button" onClick={() => pick("Outra")} className="flex min-h-12 w-full items-center px-4 py-2.5 text-left text-[16px] font-semibold text-hc-text-2" data-testid="censo-profissao-outra">
              {t(typed ? "censo.profissao_other_typed" : "censo.profissao_other")}
            </button>
          </li>
        </ul>
      )}

      {value.picked === "Outra" && (
        <input
          autoFocus
          value={value.other}
          maxLength={60}
          onChange={(e) => onChange({ picked: "Outra", other: e.target.value })}
          placeholder={t("censo.profissao_other_ph")}
          aria-label={t("censo.profissao_other_ph")}
          className={`mt-2 ${FIELD}`}
          data-testid="censo-profissao-texto"
        />
      )}
    </div>
  );
}
