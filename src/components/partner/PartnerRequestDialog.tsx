/**
 * [CAMINHO]: src/components/partner/PartnerRequestDialog.tsx
 * [MÓDULO]: Janela "Sou parceiro": o parceiro (que já votou como torcedor) pede acesso à página exclusiva.
 * O pedido cai na aba "Parceiros" do Admin, onde o Beto autoriza ou recusa. Sem login, orienta a entrar e votar.
 * Visual novo (dez/2026): só a aparência mudou; o que grava e as regras de aprovação são as mesmas.
 */
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Handshake, Loader2, X } from "lucide-react";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { roundBtn } from "@/components/hc/ClubSearchSheet";
import { cn } from "@/lib/utils";
import { useUser } from "@/contexts/UserContext";
import { supabase } from "@/integrations/supabase/client";
import { useTranslationApp } from "@/hooks/useTranslationApp";

type Status = "none" | "pending" | "approved" | "rejected" | "revoked";

const rpc = supabase.rpc.bind(supabase) as unknown as (
  fn: string,
  args?: Record<string, unknown>,
) => Promise<{ data: unknown; error: { message: string } | null }>;

export default function PartnerRequestDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const { t } = useTranslationApp();
  const { isAuthenticated, isAuthReady } = useUser();
  const [status, setStatus] = useState<Status | null>(null);
  const [company, setCompany] = useState("");
  const [contact, setContact] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!open || !isAuthenticated) return;
    let alive = true;
    setStatus(null);
    setError(false);
    (async () => {
      const { data, error: err } = await rpc("get_my_partner_status");
      if (alive) setStatus(!err && typeof data === "string" ? (data as Status) : "none");
    })();
    return () => {
      alive = false;
    };
  }, [open, isAuthenticated]);

  const canSend = company.trim().length >= 2 && contact.trim().length >= 5 && !sending;

  const send = async () => {
    setSending(true);
    setError(false);
    const { data, error: err } = await rpc("request_partner_access", {
      p_company: company,
      p_contact: contact,
      p_message: message || null,
    });
    setSending(false);
    if (err) {
      setError(true);
      return;
    }
    setStatus((typeof data === "string" ? data : "pending") as Status);
  }

  const info = (key: string) => (
    <p className="rounded-row bg-hc-surface-2 p-4 text-[15px] leading-relaxed text-hc-text-2" data-testid="partner-info">
      {t(key)}
    </p>
  );
  const field =
    "w-full rounded-input-lg border border-white/[.08] bg-hc-bg px-5 text-[16px] text-hc-text outline-none transition-colors duration-hc-fast placeholder:text-hc-off focus:border-hc-orange";
  const cta =
    "hc-press flex h-14 w-full items-center justify-center gap-2 rounded-full bg-hc-orange px-7 text-[17px] font-bold text-hc-bg transition-opacity disabled:opacity-40";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[calc(100dvh-32px)] w-[calc(100%-32px)] max-w-md gap-5 overflow-y-auto rounded-card-lg border-white/[.08] bg-hc-surface p-6 text-hc-text outline-none sm:rounded-card-lg [&>button:last-child]:hidden"
        data-testid="partner-dialog"
        tabIndex={-1}
        // abre com o foco na própria janela (sem o anel laranja no X e sem abrir o teclado do celular)
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLElement | null)?.focus();
        }}
      >
        <DialogHeader className="space-y-0 text-left sm:text-left">
          <div className="flex items-start justify-between gap-3">
            <span className="grid h-12 w-12 flex-none place-items-center rounded-full bg-hc-surface-2 text-hc-orange">
              <Handshake className="h-6 w-6" strokeWidth={1.8} aria-hidden />
            </span>
            <DialogClose className={roundBtn} aria-label={t("inicio.close")}>
              <X className="h-5 w-5" aria-hidden />
            </DialogClose>
          </div>
          <DialogTitle className="pt-4 font-display text-[28px] font-extrabold uppercase leading-none">{t("partner.title")}</DialogTitle>
          <DialogDescription className="pt-2 text-[15px] leading-relaxed text-hc-muted">{t("partner.sub")}</DialogDescription>
        </DialogHeader>

        {!isAuthReady ? (
          <Loader2 className="mx-auto h-6 w-6 animate-spin text-hc-orange" />
        ) : !isAuthenticated ? (
          <div className="space-y-4">
            {info("partner.login_needed")}
            <Link to="/" onClick={() => onOpenChange(false)} className={cta}>
              {t("partner.go_vote")}
            </Link>
          </div>
        ) : status === null ? (
          <Loader2 className="mx-auto h-6 w-6 animate-spin text-hc-orange" />
        ) : status === "pending" ? (
          info("partner.pending")
        ) : status === "approved" ? (
          info("partner.approved")
        ) : status === "rejected" ? (
          info("partner.rejected")
        ) : status === "revoked" ? (
          info("partner.revoked")
        ) : (
          <div className="space-y-3">
            <input
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder={t("partner.company")}
              aria-label={t("partner.company")}
              maxLength={120}
              className={cn(field, "h-14")}
            />
            <input
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder={t("partner.contact")}
              aria-label={t("partner.contact")}
              maxLength={160}
              className={cn(field, "h-14")}
            />
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={t("partner.message")}
              aria-label={t("partner.message")}
              maxLength={500}
              rows={3}
              className={cn(field, "resize-none py-4 leading-snug")}
            />
            {error && (
              <p className="text-[14px] font-semibold text-hc-red-text" role="alert">
                {t("partner.error")}
              </p>
            )}
            <button type="button" onClick={send} disabled={!canSend} className={cn(cta, "!mt-5")} data-testid="partner-send">
              {sending ? <Loader2 className="h-5 w-5 animate-spin" /> : t("partner.send")}
            </button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
