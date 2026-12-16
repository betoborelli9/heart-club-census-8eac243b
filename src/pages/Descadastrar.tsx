/**
 * [CAMINHO]: src/pages/Descadastrar.tsx
 * [DESCRIÇÃO]: "Não quero mais receber lembretes" (link do rodapé do e-mail de lembrete).
 * Só cancela no toque do botão: programa que abre links sozinho não cancela ninguém.
 */
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";

type State = "ask" | "sending" | "done" | "error";

const Descadastrar = () => {
  const [params] = useSearchParams();
  const p = params.get("p") ?? "";
  const [state, setState] = useState<State>("ask");

  const confirm = async () => {
    setState("sending");
    const { data, error } = await supabase.functions.invoke("email-unsubscribe", { body: { p } });
    setState(!error && data?.success ? "done" : "error");
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-hc-bg px-4">
      <div className="w-full max-w-sm rounded-3xl border border-white/10 bg-white/5 p-8 text-center">
        <h1 className="mb-3 text-2xl font-extrabold uppercase text-white">Lembretes por e-mail</h1>
        {!p ? (
          <p className="text-sm text-white/70">Este link está incompleto. Abra de novo pelo e-mail que você recebeu.</p>
        ) : state === "done" ? (
          <p className="text-sm text-white/70" role="status">
            Pronto. Não vamos mais enviar lembretes para você. O link de acesso continua funcionando quando você pedir.
          </p>
        ) : (
          <>
            <p className="mb-6 text-sm text-white/70">Toque no botão para não receber mais lembretes do Heart Club.</p>
            <button
              type="button"
              onClick={confirm}
              disabled={state === "sending"}
              className="w-full rounded-full bg-hc-orange px-6 py-3 text-sm font-bold text-black disabled:opacity-60"
            >
              {state === "sending" ? "Aguarde..." : "Não quero mais receber"}
            </button>
            {state === "error" && (
              <p className="mt-4 text-sm text-hc-orange" role="alert">Não deu certo agora. Tente de novo em instantes.</p>
            )}
          </>
        )}
        <Link to="/" className="mt-6 inline-block text-sm text-white/60 underline">Ir para o Heart Club</Link>
      </div>
    </main>
  );
};

export default Descadastrar;
