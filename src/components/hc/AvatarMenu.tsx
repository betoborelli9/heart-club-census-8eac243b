/**
 * [CAMINHO]: src/components/hc/AvatarMenu.tsx
 * [MÓDULO]: Círculo com as iniciais do torcedor (44 px) e o menu dele (design novo — LEIA-PRIMEIRO, inventário):
 * Notificações, Meus dados, Corrigir dados do clube, Enviar sugestão, Seja parceiro, Painel do administrador (só para admin)
 * e Sair. Aqui moram o "Sair" e o "Enviar sugestão", que antes ficavam soltos na tela.
 * O item de admin aparece para quem o app já trata como admin (perfil com papel admin ou o e-mail master); o acesso de verdade
 * continua conferido pela própria área de admin e pelo banco.
 */
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, LayoutDashboard, LogOut, Megaphone, MessageCircle, PencilLine, ShieldCheck } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import PartnerRequestDialog from "@/components/partner/PartnerRequestDialog";
import { useUser } from "@/contexts/UserContext";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { isMasterEmail } from "@/lib/master";
import { openFeedback } from "@/lib/feedback-bus";

export function initialsOf(name?: string | null, email?: string | null): string {
  const n = (name ?? "").trim();
  if (n) {
    const parts = n.split(/\s+/).filter(Boolean);
    const two = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : parts[0].slice(0, 2);
    return two.toUpperCase();
  }
  return (email ?? "?").trim().slice(0, 1).toUpperCase() || "?";
}

export function AvatarMenu() {
  const navigate = useNavigate();
  const { t } = useTranslationApp();
  const { user, realUser, profile, signOut } = useUser() as any;
  const [partnerOpen, setPartnerOpen] = useState(false);
  const isAdmin = profile?.role === "admin" || isMasterEmail((realUser ?? user)?.email);
  const name = profile?.nome_exibicao as string | null | undefined;

  const item = "flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl px-3 text-[15px] focus:bg-hc-surface-2 focus:text-hc-text";
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={t("hc_shell.avatar_aria")}
            className="hc-press grid h-11 w-11 place-items-center rounded-full bg-hc-surface-4 font-display text-[17px] font-bold text-hc-text"
            data-testid="avatar-menu"
          >
            {initialsOf(name, user?.email)}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64 rounded-[18px] border-white/[.07] bg-hc-surface p-1.5 text-hc-text">
          {name && <DropdownMenuLabel className="px-3 py-2 text-[13px] font-semibold text-hc-muted">{name}</DropdownMenuLabel>}
          <DropdownMenuItem className={item} onClick={() => navigate("/notificacoes")}>
            <Bell className="h-[18px] w-[18px] text-hc-muted" aria-hidden /> {t("hc_shell.menu_notifications")}
          </DropdownMenuItem>
          <DropdownMenuItem className={item} onClick={() => navigate("/gerenciar-dados")}>
            <ShieldCheck className="h-[18px] w-[18px] text-hc-muted" aria-hidden /> {t("hc_shell.menu_my_data")}
          </DropdownMenuItem>
          <DropdownMenuItem className={item} onClick={() => navigate("/correcao")}>
            <PencilLine className="h-[18px] w-[18px] text-hc-muted" aria-hidden /> {t("hc_shell.menu_fix_club")}
          </DropdownMenuItem>
          <DropdownMenuItem className={item} onClick={() => openFeedback()} data-testid="avatar-feedback">
            <MessageCircle className="h-[18px] w-[18px] text-hc-muted" aria-hidden /> {t("hc_shell.menu_feedback")}
          </DropdownMenuItem>
          <DropdownMenuItem className={item} onClick={() => setPartnerOpen(true)}>
            <Megaphone className="h-[18px] w-[18px] text-hc-muted" aria-hidden /> {t("hc_shell.menu_partner")}
          </DropdownMenuItem>
          {isAdmin && (
            <DropdownMenuItem className={item} onClick={() => navigate("/admin")} data-testid="avatar-admin">
              <LayoutDashboard className="h-[18px] w-[18px] text-hc-orange-text" aria-hidden /> {t("hc_shell.menu_admin")}
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator className="bg-white/[.07]" />
          <DropdownMenuItem
            className={item}
            onClick={async () => {
              await signOut?.();
              navigate("/entrar", { replace: true });
            }}
            data-testid="avatar-logout"
          >
            <LogOut className="h-[18px] w-[18px] text-hc-muted" aria-hidden /> {t("hc_shell.menu_logout")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <PartnerRequestDialog open={partnerOpen} onOpenChange={setPartnerOpen} />
    </>
  );
}
