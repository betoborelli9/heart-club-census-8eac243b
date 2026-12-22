/**
 * [CAMINHO]: src/components/GlobalFooter.tsx
 * [DESCRIÇÃO]: Rodapé do design novo (mockup aprovado): "Heart Club © ano" + Privacidade, Termos, Meus dados, Enviar sugestão,
 * Seja parceiro. No celular termina com 130 px livres para nunca ficar atrás da barra de baixo (bug #5).
 * Oculto nas telas de fluxo (entrada, voto, simpatias) e no admin.
 */
import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import PartnerRequestDialog from "@/components/partner/PartnerRequestDialog";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { openFeedback } from "@/lib/feedback-bus";

const HIDE_ROUTES = ["/", "/splash", "/login", "/verify", "/voting", "/profile-setup", "/convite", "/entrar", "/confirmar-voto", "/simpatias", "/completar-perfil", "/auth/google"];

const GlobalFooter = () => {
  const { pathname } = useLocation();
  const { t } = useTranslationApp();
  const [partnerOpen, setPartnerOpen] = useState(false);
  if (HIDE_ROUTES.includes(pathname)) return null;
  if (pathname.startsWith("/admin") || pathname.startsWith("/debug")) return null;

  const link = "text-hc-muted transition-colors hover:text-hc-text";
  return (
    <footer className="mx-auto mt-12 max-w-container px-5 pb-[150px] lg:px-8 lg:pb-8" data-testid="global-footer">
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[.07] pt-6 text-sm text-hc-faint">
        <span>Heart Club © {new Date().getFullYear()}</span>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          <Link to="/privacidade" className={link}>
            {t("hc_shell.footer_privacy")}
          </Link>
          <Link to="/termos" className={link}>
            {t("hc_shell.footer_terms")}
          </Link>
          <Link to="/gerenciar-dados" className={link}>
            {t("hc_shell.footer_data")}
          </Link>
          <button type="button" onClick={() => openFeedback()} className={link} data-testid="footer-feedback">
            {t("hc_shell.menu_feedback")}
          </button>
          <button type="button" onClick={() => setPartnerOpen(true)} className={link}>
            {t("hc_shell.menu_partner")}
          </button>
        </div>
      </div>
      <p className="mt-3 text-[13px] text-hc-faint">{t("hc_shell.footer_lgpd")}</p>
      <PartnerRequestDialog open={partnerOpen} onOpenChange={setPartnerOpen} />
    </footer>
  );
};

export default GlobalFooter;
