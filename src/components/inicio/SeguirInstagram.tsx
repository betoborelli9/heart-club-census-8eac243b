/**
 * [CAMINHO]: src/components/inicio/SeguirInstagram.tsx
 * [MÓDULO]: Convite discreto para seguir o @heartclubapp no Instagram, logo abaixo da saudação do Início.
 * Some sozinho quando o torcedor toca em "Seguir" (some de vez neste aparelho) ou no X (volta só depois de 30 dias).
 * Só cores da identidade (laranja, branco, cinza): nada de cor de outro clube. Não toca em nenhum dado do banco.
 */
import { useState } from "react";
import { Instagram, X } from "lucide-react";
import { useTranslation } from "react-i18next";

export const INSTAGRAM_HANDLE = "heartclubapp";
export const INSTAGRAM_URL = `https://www.instagram.com/${INSTAGRAM_HANDLE}/`;
const FOLLOWED_KEY = "hc_instagram_seguiu";
const DISMISS_KEY = "hc_instagram_dispensado";
const DISMISS_MS = 30 * 24 * 60 * 60 * 1000;

const readHidden = () => {
  try {
    if (localStorage.getItem(FOLLOWED_KEY)) return true;
    const at = Number(localStorage.getItem(DISMISS_KEY) || 0);
    return !!at && Date.now() - at < DISMISS_MS;
  } catch {
    return false; // sem armazenamento: mostra
  }
};

const remember = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* ok */
  }
};

export function SeguirInstagram() {
  const { t } = useTranslation();
  const [hidden, setHidden] = useState(readHidden);
  if (hidden) return null;

  return (
    <section
      className="relative flex items-center gap-3 rounded-full border border-hc-orange/25 bg-hc-surface py-2.5 pl-2.5 pr-2.5 shadow-[0_8px_28px_-14px_rgba(255,106,0,0.45)] sm:gap-4 sm:pr-3"
      data-testid="seguir-instagram"
    >
      <span className="grid h-11 w-11 flex-none place-items-center rounded-full bg-hc-surface-2 text-hc-orange" aria-hidden>
        <Instagram className="h-5 w-5" strokeWidth={1.9} />
      </span>
      <div className="min-w-0 flex-1 leading-tight">
        <p className="truncate text-[15px] font-bold text-hc-text">{t("inicio.ig_title")}</p>
        <p className="truncate text-[13px] text-hc-muted">
          <span className="font-semibold text-hc-text-2">@{INSTAGRAM_HANDLE}</span> · {t("inicio.ig_sub")}
        </p>
      </div>
      <a
        href={INSTAGRAM_URL}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => {
          remember(FOLLOWED_KEY, String(Date.now()));
          setHidden(true);
        }}
        className="hc-press flex h-10 flex-none items-center justify-center rounded-full bg-hc-orange px-5 text-[14px] font-bold text-hc-bg"
        data-testid="seguir-instagram-cta"
      >
        {t("inicio.ig_cta")}
      </a>
      <button
        type="button"
        onClick={() => {
          remember(DISMISS_KEY, String(Date.now()));
          setHidden(true);
        }}
        aria-label={t("inicio.ig_close")}
        className="hc-press grid h-8 w-8 flex-none place-items-center rounded-full text-hc-muted hover:text-hc-text"
        data-testid="seguir-instagram-close"
      >
        <X className="h-4 w-4" aria-hidden />
      </button>
    </section>
  );
}
