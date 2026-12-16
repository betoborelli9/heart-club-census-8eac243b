import { useState, useEffect, useMemo } from "react";
import { motion } from "framer-motion";
import { Mail, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useNavigate } from "react-router-dom";
import { useUser } from "@/contexts/UserContext";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { isMasterEmail } from "@/lib/master";
import { notVotedTarget } from "@/lib/entry-flow";
import { buildChromeIntentUrl, detectInAppBrowser } from "@/lib/in-app-browser";
import { GoogleIcon } from "@/components/GoogleIcon";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import logo from "@/assets/logo.png";
import { useStuckButtonRelease } from "@/hooks/useStuckButtonRelease";

// Configuração de Resiliência: Torcedor não pode esperar preso no loading
const NETWORK_TIMEOUT_MS = 3000;
const SUPABASE_CONNECTION_ERROR = "Estamos com instabilidade na conexão com o banco de dados. Tente o acesso por e-mail.";

const withTimeout = async <T,>(promise: Promise<T>, timeoutMs: number): Promise<T> => {
  let timeoutId: number | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timeoutId = window.setTimeout(() => reject(new Error("Tempo de conexão excedido")), timeoutMs);
  });

  try {
    return await Promise.race([promise, timeout]);
  } finally {
    if (timeoutId) window.clearTimeout(timeoutId);
  }
};

const Login = () => {
  const navigate = useNavigate();
  const { t } = useTranslationApp();
  const { user, isAuthenticated, isProfileComplete, hasVoted, isLoading, isAuthReady } = useUser();
  const { toast } = useToast();
  const [email, setEmail] = useState("");
  const [loadingProvider, setLoadingProvider] = useState<string | null>(null);
  const [isConnectingSlow, setIsConnectingSlow] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  // Navegador interno (Instagram, Facebook, TikTok…): o Google bloqueia o login ali — mesmo cuidado da tela /entrar.
  const inApp = useMemo(() => detectInAppBrowser(), []);

  // Android: abre esta mesma página no Chrome.
  const openInChrome = () => {
    try {
      window.location.href = buildChromeIntentUrl(window.location.href);
    } catch (err) {
      console.error("[LOGIN] não abriu no Chrome", err);
    }
  };

  // Monitor de redirecionamento: Se logou, despacha o torcedor para o lugar certo imediatamente
  useEffect(() => {
    if (!isLoading && isAuthenticated && isAuthReady) {
      // Master Admin entra sempre direto no dashboard (como torcedor comum).
      // Os fluxos de "primeira vez" só são reabertos via MasterTestPanel.
      if (isMasterEmail(user?.email)) {
        navigate("/dashboard", { replace: true });
        return;
      }
      if (!hasVoted) navigate(notVotedTarget(), { replace: true });
      else navigate("/dashboard", { replace: true });
    }
  }, [user, isAuthenticated, isProfileComplete, hasVoted, isLoading, isAuthReady, navigate]);

  // Monitor de lentidão: Feedback visual para não parecer que o site travou
  useEffect(() => {
    const isWaiting = !!loadingProvider || !isAuthReady || (isAuthenticated && isLoading);
    if (!isWaiting) {
      setIsConnectingSlow(false);
      return;
    }
    const timer = window.setTimeout(() => setIsConnectingSlow(true), 3000);
    return () => window.clearTimeout(timer);
  }, [loadingProvider, isAuthReady, isAuthenticated, isLoading]);

  // O botão do Google nunca fica preso girando (volta da tela do Google ou internet fraca).
  useStuckButtonRelease(loadingProvider === "google", () => setLoadingProvider((p) => (p === "google" ? null : p)));

  // --- AUTH GOOGLE (OAUTH2 COM FIX DE DNS E FLUXO IMPLÍCITO) ---
  const handleOAuth = async (provider: "google") => {
    setLoadingProvider(provider);
    setConnectionError(null);
    try {
      // Limpeza de barra final na URL para evitar erro de Redirect URI no Supabase
      const safeRedirect = window.location.origin.replace(/\/$/, "");

      const { data, error } = await withTimeout(
        supabase.auth.signInWithOAuth({
          provider,
          options: {
            redirectTo: safeRedirect,
            skipBrowserRedirect: true,
            flowType: "implicit",
            queryParams: {
              prompt: "select_account",
              access_type: "offline",
            },
          } as Parameters<typeof supabase.auth.signInWithOAuth>[0]["options"] & { flowType: "implicit" },
        }),
        NETWORK_TIMEOUT_MS,
      );

      if (error) throw error;
      if (!data?.url) throw new Error("URL de autenticação indisponível");

      window.location.assign(data.url);
    } catch (error: unknown) {
      console.error("[LOGIN_ERROR] Falha no OAuth:", error instanceof Error ? error.message : error);
      toast({ variant: "destructive", title: t("common.error"), description: SUPABASE_CONNECTION_ERROR });
      setConnectionError(SUPABASE_CONNECTION_ERROR);
      setLoadingProvider(null);
    }
  };

  // --- AUTH EMAIL (MAGIC LINK DIRETO) ---
  const handleSendLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || loadingProvider) return;

    setLoadingProvider("email");
    setConnectionError(null);
    const normalizedEmail = email.trim().toLowerCase();
    const safeRedirect = window.location.origin.replace(/\/$/, "");

    try {
      console.log("[LOGIN] → invocando heart-club-auth para", normalizedEmail);
      const { data, error } = await withTimeout(
        supabase.functions.invoke("heart-club-auth", {
          body: { email: normalizedEmail, redirectOrigin: safeRedirect },
        }),
        NETWORK_TIMEOUT_MS,
      );
      console.log("[LOGIN] ← resposta heart-club-auth", { data, error });
      if (error || (data && (data as any).error)) {
        // 429 do limite de links (magic_link_rate_limited) vem no corpo do erro;
        // preserva o código para o aviso específico lá no catch.
        let code = (data as any)?.error as string | undefined;
        if (!code && error) {
          try { code = (await (error as any).context?.json())?.error; } catch { /* segue o genérico */ }
        }
        throw new Error(code === "magic_link_rate_limited" ? code : ((data as any)?.error as string) || error?.message || "auth_failed");
      }
      toast({
        title: t("auth.login.link_sent_title"),
        description: t("auth.login.link_sent_desc"),
      });
    } catch (err) {
      console.error("[LOGIN] magic link falhou", err);
      const isLinkLimit = err instanceof Error && err.message === "magic_link_rate_limited";
      toast({
        variant: "destructive",
        title: t("auth.login.error_title"),
        description: isLinkLimit ? t("auth.login.magic_link_limit") : SUPABASE_CONNECTION_ERROR,
      });
      setConnectionError(isLinkLimit ? t("auth.login.magic_link_limit") : SUPABASE_CONNECTION_ERROR);
    } finally {
      setLoadingProvider(null);
    }
  };

  // isAuthReady === false (não basta !isAuthReady): o contexto real é boolean e começa em false;
  // já um undefined legado/mock não deve travar a tela no spinner para sempre.
  if (isAuthReady === false || (isAuthenticated && isLoading)) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-4 px-6 text-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
        {isConnectingSlow && (
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="max-w-xs text-sm text-muted-foreground"
          >
            Sincronizando com o estádio... A conexão está um pouco lenta.
          </motion.p>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4 relative overflow-hidden">
      <motion.div
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.6, type: "spring" }}
        className="w-full max-w-sm space-y-8 relative z-10"
      >
        <div className="text-center space-y-3">
          <motion.img
            src={logo}
            alt="Heart Club"
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", bounce: 0.5, delay: 0.2 }}
            className="mx-auto w-28 h-28 object-contain"
          />
          <p className="text-sm text-muted-foreground">{t("header.tagline")}</p>
        </div>

        {inApp.inApp && inApp.platform === "android" && (
          <div className="space-y-2" data-testid="inapp-android">
            <Button
              onClick={openInChrome}
              className="btn-orange-gradient h-16 w-full rounded-2xl text-lg font-black italic shadow-xl shadow-primary/20 active:scale-95"
            >
              {t("entrar.inapp_open_chrome")}
            </Button>
            <p className="text-center text-xs text-muted-foreground">{t("entrar.inapp_open_chrome_hint")}</p>
          </div>
        )}
        {inApp.inApp && inApp.platform === "ios" && (
          <p
            className="rounded-2xl border border-primary/40 bg-primary/10 p-3 text-center text-sm font-bold text-foreground"
            data-testid="inapp-ios"
          >
            {t("entrar.inapp_ios_notice")}
          </p>
        )}

        {!inApp.inApp && (
        <div className="space-y-3">
          <Button
            variant="outline"
            className="w-full h-13 font-medium glass-card-hover border-border/50 text-foreground"
            onClick={() => handleOAuth("google")}
            disabled={!!loadingProvider}
          >
            {loadingProvider === "google" ? (
              <Loader2 className="w-5 h-5 mr-2 animate-spin" />
            ) : (
              <GoogleIcon />
            )}
            {t("auth.login.google")}
          </Button>
        </div>
        )}

        {!inApp.inApp && (
        <div className="relative">
          <div className="absolute inset-0 flex items-center">
            <span className="w-full border-t border-border/50" />
          </div>
          <div className="relative flex justify-center text-xs uppercase">
            <span className="bg-background px-3 text-muted-foreground font-medium">
              {t("auth.login.divider")}
            </span>
          </div>
        </div>
        )}

        <form onSubmit={handleSendLink} className="space-y-4">
          {connectionError && (
            <p className="rounded-md border border-primary/25 bg-secondary/40 px-3 py-2 text-center text-xs text-foreground shadow-[0_0_24px_hsl(var(--primary)/0.16)]">
              {connectionError}
            </p>
          )}

          <div className="space-y-2">
            <Label htmlFor="email" className="text-sm text-muted-foreground">
              {t("auth.login.email_label")}
            </Label>
            <Input
              id="email"
              type="email"
              placeholder={t("auth.login.email_placeholder")}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-12 bg-secondary/50 border-border/50 focus:border-primary"
            />
          </div>
          <Button
            type="submit"
            className={inApp.inApp ? "w-full h-14 font-bold btn-orange-gradient rounded-xl" : "w-full h-12 font-bold btn-orange-gradient rounded-xl"}
            disabled={!!loadingProvider || !email.trim()}
          >
            {loadingProvider === "email" ? (
              <Loader2 className="w-5 h-5 mr-2 animate-spin" />
            ) : (
              <Mail className="w-5 h-5 mr-2" />
            )}
            {t("auth.login.send_link")}
          </Button>
        </form>

        <p className="text-center text-xs text-muted-foreground">
          {t("auth.login.terms")}
        </p>
      </motion.div>
    </div>
  );
};

export default Login;
