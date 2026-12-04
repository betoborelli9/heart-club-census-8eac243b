/**
 * NotFound — 404 (visual novo, 03/12/2026): em pt/en/es, com o logo do Heart Club e um caminho de volta.
 * Igual a antes: registra no console o endereço que não existe e leva ao início ("/").
 */
import { Link, useLocation } from "react-router-dom";
import { useEffect } from "react";
import { Home } from "lucide-react";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import logo from "@/assets/logo-384.png";

const NotFound = () => {
  const location = useLocation();
  const { t } = useTranslationApp();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-hc-bg px-5 text-hc-text" data-testid="not-found">
      <div className="hc-reveal w-full max-w-[460px] text-center">
        <img src={logo} alt="Heart Club" className="mx-auto h-20 w-20 rounded-[18px] object-contain" />
        <p className="mt-6 font-display text-[96px] font-extrabold leading-none text-hc-orange lg:text-[128px]">404</p>
        <h1 className="mt-2 font-display text-[32px] font-extrabold uppercase leading-tight lg:text-[40px]">{t("notfound.title")}</h1>
        <p className="mx-auto mt-2 max-w-[360px] text-[15px] text-hc-muted lg:text-[17px]">{t("notfound.desc")}</p>
        <Link
          to="/"
          className="hc-press mx-auto mt-7 flex h-14 w-full max-w-[320px] items-center justify-center gap-2 rounded-full bg-hc-orange text-[17px] font-bold text-hc-bg"
          data-testid="not-found-home"
        >
          <Home className="h-5 w-5" aria-hidden />
          {t("notfound.home")}
        </Link>
      </div>
    </div>
  );
};

export default NotFound;
