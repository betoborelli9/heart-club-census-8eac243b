/**
 * [CAMINHO]: src/pages/PrivacyManagement.tsx
 * [DESCRIÇÃO]: Tela "Gerenciar meus Dados" — direitos do titular (LGPD).
 * Solicita exclusão de conta via RPC request_account_deletion (status pending_deletion).
 * Visual novo (03/12/2026): mesmos textos, mesmos e-mails e a mesma pergunta "Tem certeza?" antes de pedir.
 * "Seu nome" (05/12/2026): o torcedor corrige o nome que veio do Google/e-mail (direito de correção da LGPD).
 */
import { useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { ArrowLeft, ShieldCheck, AlertTriangle, Loader2, Mail, Download, ChevronRight, CheckCircle2, UserRound } from "lucide-react";
import { checkDisplayName, DISPLAY_NAME_ERRORS, DISPLAY_NAME_MAX } from "@/lib/display-name";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useUser } from "@/contexts/UserContext";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";

/** Cartão "Seu nome": o nome que aparece no perfil, na lista de embaixadores, nos convites e nos e-mails. */
function DisplayNameCard() {
  const { profile, updateProfile } = useUser() as any;
  const { toast } = useToast();
  const current = ((profile?.nome_exibicao as string | null) || "").trim();
  const [value, setValue] = useState(current);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // o perfil pode chegar depois da tela: preenche com o nome atual se o torcedor ainda não digitou nada
  useEffect(() => setValue((v) => (v ? v : current)), [current]);

  const check = checkDisplayName(value);
  const changed = check.ok ? check.value !== current : value.trim() !== current;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (check.ok === false) return setError(DISPLAY_NAME_ERRORS[check.reason]);
    if (!changed) return;
    setSaving(true);
    setError(null);
    const { error: err } = (await updateProfile({ nome_exibicao: check.value })) ?? { error: null };
    setSaving(false);
    if (err) return setError("Não foi possível salvar agora. Tente de novo em instantes.");
    setValue(check.value);
    toast({ title: "Nome atualizado", description: `Agora você aparece como ${check.value}.` });
  };

  return (
    <section className="hc-reveal rounded-card-lg border border-white/[.07] bg-hc-surface p-[22px] lg:col-span-2 lg:p-8" data-testid="privacy-name">
      <span className="grid h-12 w-12 place-items-center rounded-full bg-hc-surface-2 text-hc-orange">
        <UserRound className="h-5 w-5" aria-hidden />
      </span>
      <h2 className="mt-4 font-display text-[22px] font-bold uppercase lg:text-[24px]">Seu nome</h2>
      <p className="mt-1.5 text-[15px] leading-relaxed text-hc-muted">
        Aparece no seu perfil, na lista de embaixadores, nos convites que você envia e nos e-mails do Heart Club.
      </p>
      <form onSubmit={save} className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-start" noValidate>
        <div className="min-w-0 flex-1">
          <label htmlFor="display-name" className="sr-only">Seu nome</label>
          <input
            id="display-name"
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setError(null);
            }}
            maxLength={DISPLAY_NAME_MAX + 10}
            autoComplete="name"
            placeholder="Como você quer ser chamado"
            aria-invalid={!!error}
            aria-describedby={error ? "display-name-error" : undefined}
            className="h-[52px] w-full rounded-full border border-white/[.08] bg-hc-surface-2 px-5 text-[16px] text-hc-text placeholder:text-hc-muted focus:border-hc-orange focus:outline-none aria-[invalid=true]:border-hc-red"
            data-testid="display-name-input"
          />
          {error && (
            <p id="display-name-error" role="alert" className="mt-2 px-2 text-[14px] font-semibold text-hc-red-text" data-testid="display-name-error">
              {error}
            </p>
          )}
        </div>
        <button
          type="submit"
          disabled={saving || !changed}
          className="hc-press inline-flex h-[52px] flex-none items-center justify-center gap-2 rounded-full bg-hc-orange px-7 text-[16px] font-bold text-hc-bg disabled:opacity-40"
          data-testid="display-name-save"
        >
          {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          Salvar
        </button>
      </form>
    </section>
  );
}

const PrivacyManagement = () => {
  const navigate = useNavigate();
  const { user, profile, isAuthenticated, isAuthReady } = useUser();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);

  if (!isAuthReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-hc-bg">
        <Loader2 className="h-8 w-8 animate-spin text-hc-orange" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  const alreadyRequested = Boolean((profile as any)?.deletion_requested_at);

  const handleRequestDeletion = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase.rpc("request_account_deletion" as any);
      if (error) throw error;
      toast({
        title: "Solicitação registrada",
        description: (data as any)?.message ?? "Seus dados pessoais serão ocultados em até 15 dias.",
      });
    } catch (e: any) {
      toast({ variant: "destructive", title: "Erro", description: e?.message ?? "Tente novamente." });
    } finally {
      setLoading(false);
    }
  };

  const rowCls =
    "hc-press flex min-h-[64px] items-center gap-3.5 rounded-row border border-white/[.07] bg-hc-surface-2 px-4 text-[16px] font-semibold hover:border-white/[.16]";

  return (
    <div className="min-h-screen bg-hc-bg text-hc-text" data-testid="privacy-mgmt">
      <main className="mx-auto max-w-container px-5 pt-5 lg:px-8 lg:pt-14">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="hc-press mt-0.5 grid h-11 w-11 flex-none place-items-center rounded-full bg-hc-surface-2 lg:mt-3 lg:h-12 lg:w-12"
            aria-label="Voltar"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden />
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-[40px] font-extrabold uppercase leading-[.95] lg:text-[64px]">Gerenciar meus dados</h1>
            <p className="mt-2 truncate text-[15px] text-hc-muted lg:text-[17px]">
              Conta: <span className="font-semibold text-hc-text-2">{user?.email}</span>
            </p>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-5 lg:mt-10 lg:grid-cols-2 lg:items-start lg:gap-7">
          <DisplayNameCard />

          {/* Direitos do titular */}
          <section className="hc-reveal rounded-card-lg border border-white/[.07] bg-hc-surface p-[22px] lg:p-8" data-testid="privacy-rights">
            <span className="grid h-12 w-12 place-items-center rounded-full bg-hc-surface-2 text-hc-orange">
              <ShieldCheck className="h-5 w-5" aria-hidden />
            </span>
            <h2 className="mt-4 font-display text-[22px] font-bold uppercase lg:text-[24px]">Seus direitos (LGPD)</h2>
            <p className="mt-1.5 text-[15px] leading-relaxed text-hc-muted">
              Você pode solicitar acesso, correção, portabilidade ou ocultação dos seus dados pessoais a qualquer momento.
            </p>
            <div className="mt-5 space-y-2.5">
              <a href={`mailto:admin@heartclubapp.com?subject=Solicita%C3%A7%C3%A3o%20LGPD%20-%20Acesso%20aos%20meus%20dados&body=Conta:%20${encodeURIComponent(user?.email ?? "")}`} className={rowCls} data-testid="privacy-copy">
                <Download className="h-5 w-5 flex-none text-hc-orange" aria-hidden />
                <span className="flex-1">Solicitar cópia dos dados</span>
                <ChevronRight className="h-5 w-5 flex-none text-hc-muted" aria-hidden />
              </a>
              <a href={`mailto:admin@heartclubapp.com?subject=Solicita%C3%A7%C3%A3o%20LGPD%20-%20D%C3%BAvidas&body=Conta:%20${encodeURIComponent(user?.email ?? "")}`} className={rowCls} data-testid="privacy-dpo">
                <Mail className="h-5 w-5 flex-none text-hc-orange" aria-hidden />
                <span className="flex-1">Falar com o DPO</span>
                <ChevronRight className="h-5 w-5 flex-none text-hc-muted" aria-hidden />
              </a>
            </div>
          </section>

          {/* Ocultar os dados pessoais (o voto continua) */}
          <section className="hc-reveal rounded-card-lg border border-hc-red/30 bg-hc-surface p-[22px] lg:p-8" data-testid="privacy-hide">
            <span className="grid h-12 w-12 place-items-center rounded-full bg-hc-red/10 text-hc-red">
              <AlertTriangle className="h-5 w-5" aria-hidden />
            </span>
            <h2 className="mt-4 font-display text-[22px] font-bold uppercase text-hc-red-text lg:text-[24px]">Ocultar meus dados pessoais</h2>
            <p className="mt-1.5 text-[15px] leading-relaxed text-hc-muted">
              O seu voto é definitivo e continua contando no censo. Ao pedir a ocultação, seus dados pessoais (nome, data de nascimento,
              telefone, endereço, IP e dispositivo) são ocultados em até <strong className="text-hc-text">15 dias</strong>. O voto segue contado
              apenas como número, sem o seu nome.
            </p>

            {alreadyRequested ? (
              <div className="mt-5 flex gap-3 rounded-row bg-hc-surface-2 p-4 text-[15px]" data-testid="privacy-requested">
                <CheckCircle2 className="mt-0.5 h-5 w-5 flex-none text-hc-success" aria-hidden />
                <span>
                  Sua solicitação já foi registrada em{" "}
                  <strong>{new Date((profile as any).deletion_requested_at).toLocaleDateString("pt-BR")}</strong>. Em caso de dúvidas, contate o DPO.
                </span>
              </div>
            ) : (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <button
                    type="button"
                    disabled={loading}
                    className="hc-press mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-full border border-hc-red/60 px-5 py-3 text-center text-[15px] font-bold leading-tight lg:text-[16px] text-hc-red-text hover:bg-hc-red/10 disabled:opacity-50 lg:w-auto"
                    data-testid="privacy-request"
                  >
                    {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                    Solicitar ocultação dos meus dados
                  </button>
                </AlertDialogTrigger>
                <AlertDialogContent className="rounded-card-lg border-white/[.08] bg-hc-surface text-hc-text">
                  <AlertDialogHeader>
                    <AlertDialogTitle className="font-display text-[26px] font-bold uppercase">Tem certeza?</AlertDialogTitle>
                    <AlertDialogDescription className="text-[15px] text-hc-muted">
                      Seus dados pessoais serão ocultados em até 15 dias e isso não pode ser desfeito. O seu voto continua contando, sem o seu nome.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter className="gap-2">
                    <AlertDialogCancel className="h-12 rounded-full border-white/[.12] bg-transparent px-6 text-[15px] font-semibold text-hc-text hover:bg-hc-surface-2">Cancelar</AlertDialogCancel>
                    <AlertDialogAction onClick={handleRequestDeletion} className="h-12 rounded-full bg-hc-red px-6 text-[15px] font-bold text-white hover:bg-hc-red/90">
                      Sim, ocultar meus dados
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
          </section>
        </div>
      </main>
    </div>
  );
};

export default PrivacyManagement;
