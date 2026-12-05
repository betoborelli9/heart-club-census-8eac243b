import {
  type EmailWebhookPayload,
  verifyWebhookRequest,
} from "@lovable.dev/webhooks-js";
import {
  parseEmailWebhookPayload,
  sendLovableEmail,
} from "@lovable.dev/email-js";
import { authEmail } from "../_shared/email/layout.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-lovable-signature, x-lovable-timestamp",
};

function valueFromData(data: Record<string, unknown>, key: string): string {
  const value = data[key];
  return typeof value === "string" ? value : "";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const apiKey = Deno.env.get("LOVABLE_API_KEY");
    if (!apiKey) {
      return new Response(
        JSON.stringify({ error: "Missing LOVABLE_API_KEY" }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    // Supabase "Send Email Hook" signs requests with this secret (v1,whsec_...)
    // Fallback to AUTH_HOOK_SECRET / LOVABLE_API_KEY for backward compatibility.
    const webhookSecret = Deno.env.get("SEND_EMAIL_HOOK_SECRET") ||
      Deno.env.get("AUTH_HOOK_SECRET") ||
      apiKey;

    let verified;
    try {
      verified = await verifyWebhookRequest<EmailWebhookPayload>({
        req,
        secret: webhookSecret,
        parser: parseEmailWebhookPayload,
      });
    } catch (error) {
      console.error("Webhook verification error:", error);
      return new Response(JSON.stringify({ error: "Invalid signature" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const payload = verified.payload;
    const data = payload.data ?? {};
    const emailType = valueFromData(data, "action_type") || payload.type ||
      "signup";
    const recipient = valueFromData(data, "email");
    const confirmationUrl = valueFromData(data, "url");
    const token = valueFromData(data, "token");
    const newEmail = valueFromData(data, "new_email");
    const callbackUrl = valueFromData(data, "callback_url");
    const apiBaseUrl = valueFromData(data, "api_base_url");

    if (!recipient) {
      return new Response(JSON.stringify({ error: "Missing recipient" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // visual único dos e-mails (_shared/email/layout.ts): HTML e texto puro saem juntos
    const { subject, html, text } = authEmail(emailType, { confirmationUrl, token, newEmail });

    const result = await sendLovableEmail(
      {
        run_id: payload.run_id,
        to: recipient,
        from: "Heart Club <admin@heartclubapp.com>",
        subject,
        html,
        text,
        purpose: "auth",
        idempotency_key: payload.run_id,
      },
      {
        apiKey,
        apiBaseUrl: apiBaseUrl || undefined,
        sendUrl: callbackUrl || undefined,
      },
    );

    return new Response(JSON.stringify({ success: true, result }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("auth-email-hook error:", err);
    return new Response(
      JSON.stringify({ error: "Email service temporarily unavailable" }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  }
});
