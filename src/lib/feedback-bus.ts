/**
 * [CAMINHO]: src/lib/feedback-bus.ts
 * [MÓDULO]: Abre o "Enviar sugestão" (FeedbackWidget, o mesmo fluxo de hoje: WhatsApp oficial + cópia para o Admin)
 * a partir do rodapé e do menu do avatar. O botão flutuante saiu do canto da tela porque cobria conteúdo (bug #6).
 */
export const OPEN_FEEDBACK_EVENT = "hc:open-feedback";

export function openFeedback() {
  window.dispatchEvent(new CustomEvent(OPEN_FEEDBACK_EVENT));
}
