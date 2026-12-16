/**
 * [CAMINHO]: src/components/inicio/SeguirInstagram.tsx
 * [MÓDULO]: Convite discreto do @heartclubapp logo abaixo da saudação do Início, em dois momentos no mesmo lugar:
 * 1) "Seguir"; 2) depois que o torcedor toca em Seguir, "Chame um amigo" (manda o link do perfil).
 * O Instagram não conta ao site quem seguiu: vale o toque no botão, neste aparelho. O X esconde por 30 dias.
 * Só cores da identidade (laranja, branco, cinza): nada de cor de outro clube. Não toca em nenhum dado do banco.
 */
import { useState } from "react";
import { Instagram, Share2, X } from "lucide-react";
import { useTranslation } from "react-i18next";

export const INSTAGRAM_HANDLE = "heartclubapp";
export const INSTAGRAM_URL = `https://www.instagram.com/${INSTAGRAM_HANDLE}/`;
const FOLLOWED_KEY = "hc_instagram_seguiu";
const DISMISS_KEY = "hc_instagram_dispensado";
const INVITE_DISMISS_KEY = "hc_instagram_convite_dispensado";
const DISMISS_MS = 30 * 24 * 60 * 60 * 1000;

type Step = "follow" | "invite" | "hidden";

const recent = (key: string) => {
  const at = Number(localStorage.getItem(key) || 0);
  return !!at && Date.now() - at < DISMISS_MS;
};

const readStep = (): Step => {
  try {
    if (localStorage.getItem(FOLLOWED_KEY)) return recent(INVITE_DISMISS_KEY) ? "hidden" : "invite";
    return recent(DISMISS_KEY) ? "hidden" : "follow";
  } catch {
    return "follow"; // sem armazenamento: mostra
  }
};

const remember = (key: string) => {
  try {
    localStorage.setItem(key, String(Date.now()));
  } catch {
    /* ok */
  }
};

const ACTION = "hc-press flex h-10 flex-none items-center justify-center gap-1.5 rounded-full bg-hc-orange px-4 text-[14px] font-bold text-hc-bg";

export function SeguirInstagram() {
  const { t } = useTranslation();
  const [step, setStep] = useState<Step>(readStep);
  if (step === "hidden") return null;
  const inviting = step === "invite";

  const invite = async () => {
    const text = `${t("inicio.ig_invite_text")} ${INSTAGRAM_URL}`;
    if (navigator.share) {
      try {
        await navigator.share({ text });
        return;
      } catch (e) {
        if ((e as Error)?.name === "AbortError") return; // a pessoa só fechou a janela
      }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  };

  return (
    <section
      className="relative flex items-center gap-2.5 rounded-full border border-hc-orange/25 bg-hc-surface py-2.5 pl-2.5 pr-2.5 shadow-[0_8px_28px_-14px_rgba(255,106,0,0.45)] sm:gap-4 sm:pr-3"
      data-testid={inviting ? "chamar-instagram" : "seguir-instagram"}
    >
      <span className="grid h-11 w-11 flex-none place-items-center rounded-full bg-hc-surface-2 text-hc-orange" aria-hidden>
        <Instagram className="h-5 w-5" strokeWidth={1.9} />
      </span>
      <div className="min-w-0 flex-1 leading-tight">
        <p className="text-[14px] font-bold text-hc-text sm:text-[15px]">{t(inviting ? "inicio.ig_invite_title" : "inicio.ig_title")}</p>
        <p className="text-[13px] font-bold text-hc-orange">@{INSTAGRAM_HANDLE}</p>
      </div>
      {inviting ? (
        <button type="button" onClick={() => void invite()} className={ACTION} data-testid="chamar-instagram-cta">
          <Share2 className="hidden h-4 w-4 sm:block" aria-hidden />
          {t("inicio.ig_invite_cta")}
        </button>
      ) : (
        <a
          href={INSTAGRAM_URL}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => {
            remember(FOLLOWED_KEY);
            // troca depois do clique, para o link abrir antes de sair da tela
            setTimeout(() => setStep("invite"), 0);
          }}
          className={ACTION}
          data-testid="seguir-instagram-cta"
        >
          {t("inicio.ig_cta")}
        </a>
      )}
      <button
        type="button"
        onClick={() => {
          remember(inviting ? INVITE_DISMISS_KEY : DISMISS_KEY);
          setStep("hidden");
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
