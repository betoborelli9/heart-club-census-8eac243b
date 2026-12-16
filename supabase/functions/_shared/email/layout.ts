/**
 * [CAMINHO]: supabase/functions/_shared/email/layout.ts
 * [MÓDULO]: FONTE ÚNICA do visual dos e-mails do Heart Club (mesma identidade das telas novas).
 * Toda função que envia e-mail monta o conteúdo aqui e recebe { html, text } juntos: a versão em texto puro
 * ajuda a não cair no spam e é o que relógios e leitores de tela mostram.
 *
 * Regras de e-mail (Gmail, Outlook, Apple Mail):
 *  - layout em tabelas e estilo escrito em cada elemento (muitos programas ignoram <style> e CSS moderno);
 *  - imagens com endereço completo (https), tamanho fixo e texto alternativo; nenhuma imagem é obrigatória para ler;
 *  - botão "à prova de tudo" (célula colorida + link) e o link escrito por extenso logo abaixo;
 *  - todo texto que vem de fora (nome do clube, do torcedor) passa por escapeHtml.
 * Cores = tokens do site (src/styles/hc-tokens.css). Logo = o ORIGINAL do Heart Club (nunca trocar).
 * Sem dependência do Deno: roda também nos testes do site (vitest).
 */

export const SITE_URL = "https://www.votenoseutime.com.br";
export const LOGO_URL = `${SITE_URL}/email/heart-club-logo.png`;
/** Remetente padrão enquanto o domínio novo não é verificado no Resend (troca pela variável EMAIL_FROM, sem novo deploy). */
export const DEFAULT_FROM = "Heart Club <admin@heartclubapp.com>";
/** Caixa que existe e recebe respostas (o torcedor que responde o e-mail não pode cair no vazio). */
export const DEFAULT_REPLY_TO = "admin@heartclubapp.com";

const C = {
  bg: "#0B0B0C",
  surface: "#151517",
  surface2: "#1A1A1D",
  line: "#232326",
  text: "#F5F5F5",
  text3: "#C4C4CC",
  muted: "#A1A1AA",
  faint: "#71717A",
  orange: "#FF6B00",
  orangeText: "#FF8A3D",
  onOrange: "#0B0B0C",
};
const DISPLAY = "'Barlow Condensed','Arial Narrow','Helvetica Neue',Arial,sans-serif";
const BODY = "Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif";

export const escapeHtml = (s: string) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

export type EmailContent = {
  /** Texto que aparece na lista de e-mails, ao lado do assunto (não aparece dentro do e-mail). */
  preheader: string;
  /** Linha pequena em laranja acima do título (ex.: "Acesso à sua conta"). */
  eyebrow?: string;
  /** Título em caixa alta, como nas telas. A parte em `highlight` fica laranja (ex.: "Seu voto no " + "Flamengo"). */
  title: string;
  highlight?: string;
  paragraphs: string[];
  cta?: { label: string; url: string };
  /** Caixa discreta de segurança/validade (ex.: "O link vale por 15 minutos…"). */
  note?: string;
  /** Por que a pessoa recebeu este e-mail (rodapé). */
  reason: string;
  /** Link "não quero receber" (só lembretes; o link de acesso não tem, porque a pessoa acabou de pedir). */
  unsubscribeUrl?: string;
  /** Pixel de abertura (só campanhas). */
  trackingPixelUrl?: string;
};

const P = (text: string) =>
  `<p style="margin:0 0 14px;font-family:${BODY};font-size:16px;line-height:1.6;color:${C.text3};">${escapeHtml(text)}</p>`;

function button(label: string, url: string) {
  const href = escapeHtml(url);
  return `
<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:28px auto 0;">
  <tr>
    <td align="center" bgcolor="${C.orange}" style="border-radius:999px;background:${C.orange};">
      <a href="${href}" target="_blank" style="display:inline-block;padding:16px 36px;font-family:${BODY};font-size:16px;font-weight:700;line-height:1.2;color:${C.onOrange};text-decoration:none;border-radius:999px;">${escapeHtml(label)}&nbsp;&rarr;</a>
    </td>
  </tr>
</table>
<p style="margin:18px 0 0;font-family:${BODY};font-size:12px;line-height:1.5;color:${C.faint};text-align:center;">
  Se o botão não abrir, copie e cole este endereço no navegador:<br />
  <a href="${href}" target="_blank" style="color:${C.orangeText};text-decoration:underline;word-break:break-all;">${href}</a>
</p>`;
}

/** Monta o e-mail inteiro (HTML + texto puro) com a identidade do Heart Club. */
export function renderEmail(c: EmailContent): { html: string; text: string } {
  const title = escapeHtml(c.title);
  const hl = c.highlight ? `<span style="color:${C.orange};">${escapeHtml(c.highlight)}</span>` : "";
  const preheaderPad = "&#847;&zwnj;&nbsp;".repeat(40); // impede o programa de puxar o resto do texto para a prévia

  const html = `<!DOCTYPE html>
<html lang="pt-BR" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="x-apple-disable-message-reformatting" />
<meta name="color-scheme" content="dark" />
<meta name="supported-color-schemes" content="dark" />
<title>${title}${c.highlight ? escapeHtml(c.highlight) : ""}</title>
<link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@800&amp;family=Inter:wght@400;600;700&amp;display=swap" rel="stylesheet" />
</head>
<body style="margin:0;padding:0;background:${C.bg};-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.bg};">${escapeHtml(c.preheader)}${preheaderPad}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.bg}" style="background:${C.bg};">
  <tr>
    <td align="center" style="padding:32px 16px 40px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;">
        <tr>
          <td align="center" style="padding:0 0 20px;">
            <a href="${SITE_URL}" target="_blank" style="text-decoration:none;">
              <img src="${LOGO_URL}" width="88" height="88" alt="Heart Club" style="display:block;width:88px;height:88px;border:0;border-radius:20px;" />
            </a>
          </td>
        </tr>
        <tr>
          <td bgcolor="${C.surface}" style="background:${C.surface};border:1px solid ${C.line};border-radius:28px;padding:36px 28px 32px;">
            ${c.eyebrow ? `<p style="margin:0 0 10px;font-family:${BODY};font-size:12px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:${C.orangeText};text-align:center;">${escapeHtml(c.eyebrow)}</p>` : ""}
            <h1 style="margin:0 0 18px;font-family:${DISPLAY};font-size:38px;font-weight:800;line-height:1.02;letter-spacing:.3px;text-transform:uppercase;color:${C.text};text-align:center;">${title}${hl}</h1>
            <div style="text-align:center;">${c.paragraphs.map(P).join("")}</div>
            ${c.cta ? button(c.cta.label, c.cta.url) : ""}
            ${
              c.note
                ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:28px;"><tr><td bgcolor="${C.surface2}" style="background:${C.surface2};border-radius:16px;padding:14px 18px;font-family:${BODY};font-size:13px;line-height:1.55;color:${C.muted};text-align:center;">${escapeHtml(c.note)}</td></tr></table>`
                : ""
            }
          </td>
        </tr>
        <tr>
          <td align="center" style="padding:24px 12px 0;font-family:${BODY};font-size:12px;line-height:1.6;color:${C.faint};">
            ${escapeHtml(c.reason)}<br />
            <a href="${SITE_URL}/privacidade" target="_blank" style="color:${C.muted};text-decoration:underline;">Privacidade</a>
            &nbsp;·&nbsp;
            <a href="${SITE_URL}/termos" target="_blank" style="color:${C.muted};text-decoration:underline;">Termos de Uso</a>
            ${c.unsubscribeUrl ? `<br /><a href="${escapeHtml(c.unsubscribeUrl)}" target="_blank" style="color:${C.muted};text-decoration:underline;">Não quero mais receber lembretes</a>` : ""}
            <br /><span style="color:${C.faint};">Heart Club · O censo global de torcidas · votenoseutime.com.br</span>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
${c.trackingPixelUrl ? `<img src="${escapeHtml(c.trackingPixelUrl)}" width="1" height="1" alt="" style="display:block;width:1px;height:1px;border:0;" />` : ""}
</body>
</html>`;

  const text = [
    c.eyebrow ? c.eyebrow.toUpperCase() : null,
    `${c.title}${c.highlight ?? ""}`.toUpperCase(),
    "",
    ...c.paragraphs.flatMap((p) => [p, ""]),
    c.cta ? `${c.cta.label}: ${c.cta.url}` : null,
    c.cta ? "" : null,
    c.note ?? null,
    c.note ? "" : null,
    "—",
    c.reason,
    `Privacidade: ${SITE_URL}/privacidade · Termos: ${SITE_URL}/termos`,
    c.unsubscribeUrl ? `Não quero mais receber lembretes: ${c.unsubscribeUrl}` : null,
    "Heart Club · O censo global de torcidas · votenoseutime.com.br",
  ]
    .filter((l): l is string => l !== null)
    .join("\n");

  return { html, text };
}

/* ---------- Conteúdos prontos (usados pelas funções; testados) ---------- */

export const MAGIC_LINK_SUBJECT = "Seu link de acesso ao Heart Club";

export function magicLinkEmail(accessUrl: string, minutes = 15) {
  return renderEmail({
    preheader: `Toque para entrar. O link vale por ${minutes} minutos.`,
    eyebrow: "Acesso à sua conta",
    title: "Entre no ",
    highlight: "Heart Club",
    paragraphs: ["Toque no botão abaixo para entrar. Não precisa de senha."],
    cta: { label: "Entrar no Heart Club", url: accessUrl },
    note: `O link vale por ${minutes} minutos e só pode ser usado uma vez. Se não foi você que pediu, é só ignorar este e-mail: nada muda na sua conta.`,
    reason: "Você recebeu este e-mail porque pediu um link de acesso no Heart Club.",
  });
}

export const reminderSubject = (club: string) => `Seu voto no ${club} está esperando`;

export function pendingVoteReminderEmail(club: string, accessUrl: string, unsubscribeUrl?: string) {
  return renderEmail({
    unsubscribeUrl,
    preheader: "Falta só um toque para confirmar o seu voto.",
    eyebrow: "Seu voto",
    title: "Seu voto no ",
    highlight: club,
    paragraphs: ["Falta só um toque para confirmar o seu voto e colocar a sua cidade no mapa da torcida."],
    cta: { label: "Confirmar meu voto", url: accessUrl },
    note: "O link vale por 7 dias e só pode ser usado uma vez. Este é um lembrete único: não vamos mandar outro.",
    reason: "Você recebeu este e-mail porque começou a votar no Heart Club e o voto ainda não foi confirmado.",
  });
}

/** E-mails de conta enviados pelo Supabase (gancho auth-email-hook). Sem emoji no assunto. */
export type AuthEmailType = "signup" | "magiclink" | "recovery" | "invite" | "email_change" | "reauthentication";
export const AUTH_SUBJECTS: Record<AuthEmailType, string> = {
  signup: "Confirme seu cadastro no Heart Club",
  magiclink: "Seu link de acesso ao Heart Club",
  recovery: "Redefinir o acesso à sua conta Heart Club",
  invite: "Você foi convidado para o Heart Club",
  email_change: "Confirme o novo e-mail da sua conta Heart Club",
  reauthentication: "Seu código de verificação do Heart Club",
};

export function authEmail(type: string, d: { confirmationUrl?: string; token?: string; newEmail?: string }) {
  const t = (type in AUTH_SUBJECTS ? type : "signup") as AuthEmailType;
  const url = d.confirmationUrl || SITE_URL;
  const code = (d.token || "").slice(0, 6);
  const ignore = "Se não foi você que pediu, é só ignorar este e-mail: nada muda na sua conta.";
  const base = { reason: "Você recebeu este e-mail por causa de uma ação na sua conta do Heart Club." };
  switch (t) {
    case "magiclink":
      return { subject: AUTH_SUBJECTS[t], ...renderEmail({ ...base, preheader: "Toque para entrar no Heart Club.", eyebrow: "Acesso à sua conta", title: "Entre no ", highlight: "Heart Club", paragraphs: ["Toque no botão abaixo para entrar. Não precisa de senha."], cta: { label: "Entrar no Heart Club", url }, note: `${code ? `Código: ${code}. ` : ""}O link só pode ser usado uma vez. ${ignore}` }) };
    case "recovery":
      return { subject: AUTH_SUBJECTS[t], ...renderEmail({ ...base, preheader: "Toque para redefinir o acesso.", eyebrow: "Sua conta", title: "Redefinir ", highlight: "acesso", paragraphs: ["Recebemos um pedido para redefinir o acesso à sua conta."], cta: { label: "Redefinir acesso", url }, note: ignore }) };
    case "invite":
      return { subject: AUTH_SUBJECTS[t], ...renderEmail({ ...base, preheader: "Seu convite para o censo global de torcidas.", eyebrow: "Convite", title: "Bem-vindo ao ", highlight: "Heart Club", paragraphs: ["Você foi convidado para o Heart Club, o censo global de torcidas."], cta: { label: "Aceitar convite", url }, note: ignore }) };
    case "email_change":
      return { subject: AUTH_SUBJECTS[t], ...renderEmail({ ...base, preheader: "Confirme o novo e-mail da sua conta.", eyebrow: "Sua conta", title: "Confirme o ", highlight: "novo e-mail", paragraphs: [d.newEmail ? `Confirme que ${d.newEmail} passa a ser o e-mail da sua conta.` : "Confirme o novo e-mail da sua conta."], cta: { label: "Confirmar e-mail", url }, note: ignore }) };
    case "reauthentication":
      return { subject: AUTH_SUBJECTS[t], ...renderEmail({ ...base, preheader: `Seu código: ${code}`, eyebrow: "Verificação", title: "Seu ", highlight: "código", paragraphs: ["Use este código para confirmar que é você:", code || "—"], note: `O código só pode ser usado uma vez. ${ignore}` }) };
    default:
      return { subject: AUTH_SUBJECTS.signup, ...renderEmail({ ...base, preheader: "Confirme seu cadastro no Heart Club.", eyebrow: "Cadastro", title: "Confirme seu ", highlight: "cadastro", paragraphs: ["Falta só confirmar o seu e-mail para entrar no Heart Club."], cta: { label: "Confirmar cadastro", url }, note: ignore }) };
  }
}

export function campaignEmail(lines: string[], trackingPixelUrl?: string) {
  return renderEmail({
    preheader: lines[0] ?? "Novidades do Heart Club",
    title: "Heart ",
    highlight: "Club",
    paragraphs: lines,
    cta: { label: "Abrir o Heart Club", url: SITE_URL },
    reason: "Você recebeu este e-mail porque tem uma conta no Heart Club.",
    trackingPixelUrl,
  });
}
