// Modelo único dos e-mails (supabase/functions/_shared/email/layout.ts): identidade nova + boas práticas anti-spam.
import { describe, expect, it } from "vitest";
import {
  AUTH_SUBJECTS,
  LOGO_URL,
  MAGIC_LINK_SUBJECT,
  SITE_URL,
  authEmail,
  campaignEmail,
  magicLinkEmail,
  pendingVoteReminderEmail,
  reminderSubject,
} from "../../supabase/functions/_shared/email/layout";

const EMOJI = /\p{Extended_Pictographic}/u;
const LINK = "https://www.votenoseutime.com.br/voting?token=abc-123";

describe("e-mail de acesso", () => {
  const { html, text } = magicLinkEmail(LINK, 15);

  it("assunto sem emoji", () => {
    expect(EMOJI.test(MAGIC_LINK_SUBJECT)).toBe(false);
    Object.values(AUTH_SUBJECTS).forEach((s) => expect(EMOJI.test(s)).toBe(false));
  });

  it("sai com versão em texto puro, com o link e a validade", () => {
    expect(text).toContain(LINK);
    expect(text).toContain("15 minutos");
    expect(text).not.toMatch(/<[a-z]/i);
  });

  it("logo original servido pelo site oficial (https, tamanho fixo, texto alternativo)", () => {
    expect(LOGO_URL).toBe(`${SITE_URL}/email/heart-club-logo.png`);
    expect(html).toContain(`src="${LOGO_URL}" width="88" height="88" alt="Heart Club"`);
    expect(html).not.toContain("heartclubapp.com/logo.png"); // endereço antigo devolvia página, não imagem
  });

  it("todos os links são absolutos e do site oficial", () => {
    const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]).filter((h) => !h.startsWith("https://fonts."));
    expect(hrefs.length).toBeGreaterThan(0);
    hrefs.forEach((h) => expect(h.startsWith(SITE_URL)).toBe(true));
  });

  it("botão e link por extenso (caso o botão não abra)", () => {
    expect(html.split(LINK).length - 1).toBe(3); // botão + texto do link + href do texto
  });
});

describe("cancelar lembretes", () => {
  const sair = "https://www.votenoseutime.com.br/descadastrar?p=1";
  it("o lembrete tem o link de cancelar; o link de acesso não", () => {
    const lembrete = pendingVoteReminderEmail("Flamengo", LINK, sair);
    expect(lembrete.html).toContain(`href="${sair}"`);
    expect(lembrete.text).toContain(sair);
    expect(magicLinkEmail(LINK).html).not.toContain("Não quero mais receber");
  });
});

describe("conteúdo de fora é escapado", () => {
  it("nome de clube com HTML não vira código", () => {
    const { html } = pendingVoteReminderEmail('<script>alert("x")</script>', LINK);
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(reminderSubject("Flamengo")).toBe("Seu voto no Flamengo está esperando");
  });

  it("campanha: cada linha vira parágrafo escapado e o pixel fica no fim", () => {
    const { html, text } = campaignEmail(["Olá, <b>Ana</b>", "Novidade"], "https://x.supabase.co/functions/v1/track-email-open?id=1");
    expect(html).toContain("Olá, &lt;b&gt;Ana&lt;/b&gt;");
    expect(text).toContain("Olá, <b>Ana</b>");
    expect(html).toContain('width="1" height="1"');
  });
});

describe("e-mails de conta (Supabase)", () => {
  it("cada tipo tem assunto próprio e o link de confirmação", () => {
    const url = "https://www.votenoseutime.com.br/auth/confirm?x=1";
    for (const type of ["signup", "magiclink", "recovery", "invite", "email_change"]) {
      const e = authEmail(type, { confirmationUrl: url });
      expect(e.subject).toBe(AUTH_SUBJECTS[type as keyof typeof AUTH_SUBJECTS]);
      expect(e.text).toContain(url);
    }
  });
  it("tipo desconhecido cai no de cadastro; código de verificação aparece", () => {
    expect(authEmail("???", {}).subject).toBe(AUTH_SUBJECTS.signup);
    expect(authEmail("reauthentication", { token: "123456" }).text).toContain("123456");
  });
});
