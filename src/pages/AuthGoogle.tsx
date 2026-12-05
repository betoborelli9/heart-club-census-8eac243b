/**
 * [CAMINHO]: src/pages/AuthGoogle.tsx
 * [MÓDULO]: Volta do Google (/auth/google#id_token=…). Confere o retorno (state + nonce, em google-identity.ts),
 * entrega o token ao Supabase (signInWithIdToken) e segue para "/", que leva cada torcedor ao lugar certo
 * (confirmar o voto escolhido antes, ou o painel). Deu errado ou cancelou: volta para "Entre na sua conta" com aviso.
 */
import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { readGoogleCallback } from "@/lib/google-identity";

export default function AuthGoogle() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { t } = useTranslationApp();
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const back = (title?: string) => {
      if (title) toast({ variant: "destructive", title });
      navigate("/entrar?ja-votei=1", { replace: true });
    };
    const cb = readGoogleCallback(window.location.hash);
    // o token não fica no endereço nem no histórico
    window.history.replaceState(window.history.state, "", window.location.pathname);
    if (cb.ok === false) return back(cb.reason === "cancelled" ? undefined : t("entrar.login_error"));
    void (async () => {
      const { error } = await supabase.auth.signInWithIdToken({ provider: "google", token: cb.idToken, nonce: cb.nonce });
      if (error) {
        console.error("[AUTH_GOOGLE] signInWithIdToken falhou", error.message);
        return back(t("entrar.login_error"));
      }
      navigate("/", { replace: true });
    })();
  }, [navigate, toast, t]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-hc-bg" data-testid="auth-google">
      <Loader2 className="h-8 w-8 animate-spin text-hc-orange" aria-label="Entrando" />
    </div>
  );
}
