/**
 * 📁 src/components/AppNavBar.tsx
 * 🧭 Barra de baixo do CELULAR (design novo, mockup aprovado — DESIGN-SYSTEM seção 4):
 * cápsula flutuante (16 px das bordas; no tablet, no máximo 520 px e centralizada para os ícones não ficarem espalhados; 20 px do fim, 72 px de altura, fundo rgba(28,28,31,.92), raio 999, sombra --shadow-nav).
 * 5 itens: Início, Jogos, Ranking, Mapa, Embaixador. Item ativo = pílula laranja de 56 px com ícone + nome (texto preto);
 * os outros só o ícone (24 px, traço 1.8) com nome acessível. Atrás da barra, um degradê de 130 px que não recebe clique.
 * Movimento: a pílula laranja DESLIZA até o item tocado enquanto ele estica e mostra o nome; o ícone dá um pulinho e o
 * Android vibra de leve. Tudo some com "reduzir movimento".
 * Rolar para baixo encolhe a barra (86%, encostando no fim da tela); subir um pouco, chegar ao topo/fim ou trocar de
 * tela a traz de volta (useCompactOnScroll). Com ela pequena, UM toque no item já leva à aba (a barra não muda de
 * tamanho no meio do toque). Só "scale"/"translate": a página não é recalculada.
 * No computador a navegação fica no cabeçalho (AppHeader). O atalho do Admin continua só para o Master.
 */

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Home, Trophy, Map, Megaphone, LayoutDashboard, CalendarDays } from "lucide-react";
import { cn } from "@/lib/utils";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { useUser } from "@/contexts/UserContext";
import { isMasterEmail } from "@/lib/master";
import { useCompactOnScroll } from "@/hooks/useCompactOnScroll";

// rotas que também contam como o item (ex.: /clube/:id pertence a "Início"; /ranking e /estatisticas são o Ranking)
export const NAV_MATCH: Record<string, (p: string) => boolean> = {
  "/dashboard": (p) => p === "/dashboard" || p === "/noticias",
  "/jogos": (p) => p === "/jogos" || p.startsWith("/clube/"), // mockup: a Página do clube fica dentro de Jogos
  "/stats": (p) => p === "/stats" || p === "/ranking" || p === "/estatisticas",
  "/mapa-calor": (p) => p === "/mapa-calor",
  "/embaixador": (p) => p === "/embaixador" || p === "/embaixadores" || p === "/painel-embaixador",
  "/admin": (p) => p.startsWith("/admin"),
};

export function useNavItems() {
  const { t } = useTranslationApp();
  const { user } = useUser();
  const isMasterAdmin = isMasterEmail(user?.email);
  return [
    { to: "/dashboard", label: t("navbar.home"), long: t("navbar.home"), icon: Home },
    { to: "/jogos", label: t("navbar.games"), long: t("navbar.games"), icon: CalendarDays },
    { to: "/stats", label: t("navbar.ranking"), long: t("navbar.ranking"), icon: Trophy },
    { to: "/mapa-calor", label: t("navbar.map"), long: t("navbar.map_long"), icon: Map },
    { to: "/embaixador", label: t("navbar.ambassadors"), long: t("navbar.ambassadors"), icon: Megaphone },
    // Atalho pro painel admin, visível só pro master admin (betoborelli9)
    ...(isMasterAdmin ? [{ to: "/admin", label: t("navbar.admin"), long: t("navbar.admin"), icon: LayoutDashboard }] : []),
  ];
}

const ITEM = 52; // largura do item sem nome (ícone)
const PAD = 8; // px-2 da cápsula

/** Vibração curtinha no toque (Android). iPhone e computador ignoram. */
export function tapHaptic() {
  try {
    (navigator as any).vibrate?.(8);
  } catch {
    /* sem vibração */
  }
}

/**
 * Posição de cada item numa fila "justify-between": o espaço que sobra é dividido igual entre os itens.
 * Com isso a pílula laranja e as larguras dos itens animam JUNTAS para o lugar final, sem medir no meio da animação.
 */
export function navLayout(widths: number[], inner: number): { x: number[]; gap: number } {
  const n = widths.length;
  const free = Math.max(0, inner - widths.reduce((a, b) => a + b, 0));
  const gap = n > 1 ? free / (n - 1) : 0;
  const x: number[] = [];
  let acc = 0;
  widths.forEach((w, i) => {
    x.push(acc + i * gap);
    acc += w;
  });
  return { x, gap };
}

export default function AppNavBar() {
  const { t } = useTranslationApp();
  const { pathname } = useLocation();
  const items = useNavItems();
  const navRef = useRef<HTMLElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState<number[]>([]); // largura de cada item COM o nome
  const [inner, setInner] = useState(0);
  const [ready, setReady] = useState(false); // 1ª pintura sem animar (a pílula já nasce no lugar)
  const { compact, expand } = useCompactOnScroll(pathname);

  const labelsKey = items.map((i) => i.label).join("|");
  const activeIdx = items.findIndex(({ to }) => (NAV_MATCH[to] ?? ((p: string) => p === to))(pathname));

  // mede o nome de cada item (fila invisível) e a largura útil da cápsula; refaz se a tela ou o idioma mudar
  useLayoutEffect(() => {
    const measure = () => {
      const kids = measureRef.current ? Array.from(measureRef.current.children) : [];
      const next = kids.map((k) => Math.ceil((k as HTMLElement).getBoundingClientRect().width));
      setFull((prev) => (prev.length === next.length && prev.every((v, i) => v === next[i]) ? prev : next));
      if (navRef.current) setInner(navRef.current.clientWidth - PAD * 2);
    };
    measure();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    if (ro && navRef.current) ro.observe(navRef.current);
    (document as any).fonts?.ready?.then?.(measure);
    return () => ro?.disconnect();
  }, [labelsKey]);

  useEffect(() => {
    if (!full.length || !inner) return;
    const id = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(id);
  }, [full.length, inner]);

  const widths = items.map((_, i) => (i === activeIdx ? full[i] || ITEM : ITEM));
  const { x } = navLayout(widths, inner);
  const measured = full.length === items.length && inner > 0;

  return (
    <div className="lg:hidden">
      {/* degradê atrás da barra: o conteúdo some suave por baixo, sem receber clique */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-x-0 bottom-0 z-30 h-[130px]"
        style={{ background: "linear-gradient(to bottom, transparent, rgba(11,11,12,.7))" }}
      />
      <nav
        ref={navRef}
        className="hc-nav-enter hc-nav-shell fixed left-4 right-4 z-40 md:left-[max(16px,calc(50%-260px))] md:right-[max(16px,calc(50%-260px))] flex h-[72px] items-center justify-between rounded-full border border-white/[.08] px-2 shadow-nav"
        style={{ bottom: "calc(20px + env(safe-area-inset-bottom))", background: "rgba(28,28,31,.92)", backdropFilter: "blur(12px)" }}
        aria-label={t("navbar.aria")}
        data-testid="app-navbar"
        data-compact={compact ? "true" : "false"}
        // Teclado (Tab): a barra cresce ao receber foco. No toque, nada muda durante o toque (senão o ícone foge do dedo
        // e o clique se perde); tocar num item navega direto e a troca de tela já traz a barra de volta.
        onFocusCapture={compact ? (e) => (e.target as HTMLElement).matches?.(":focus-visible") && expand() : undefined}
        // toque fora dos itens (bordas da cápsula) com a barra pequena: só faz crescer
        onClick={compact ? (e) => e.target === e.currentTarget && expand() : undefined}
      >
        {/* pílula laranja: desliza até o item tocado e estica/encolhe junto com ele */}
        {activeIdx >= 0 && measured && (
          <span
            aria-hidden
            className={cn("hc-nav-pill pointer-events-none absolute left-2 top-2 h-14 rounded-full bg-hc-orange", ready && "hc-nav-pill-anim")}
            style={{ width: widths[activeIdx], transform: `translateX(${x[activeIdx]}px)` }}
            data-testid="nav-pill"
          />
        )}
        {items.map(({ to, label, icon: Icon }, i) => {
          const active = i === activeIdx;
          return (
            <Link
              key={to}
              to={to}
              onClick={() => {
                tapHaptic();
                if (active) expand(); // mesma tela: a rota não muda, então a barra cresce aqui
              }}
              aria-current={active ? "page" : undefined}
              aria-label={active ? undefined : label}
              data-active={active ? "true" : "false"}
              className={cn(
                "hc-nav-item relative z-10 flex h-14 flex-none items-center justify-center overflow-hidden rounded-full",
                active ? "text-hc-on-orange" : "text-hc-text-2",
                ready && "hc-nav-item-anim",
                // sem medida ainda (1ª pintura / testes): o item ativo pinta a própria pílula
                active && !measured && "bg-hc-orange",
              )}
              style={{ width: measured ? widths[i] : active ? undefined : ITEM, paddingInline: active && !measured ? 16 : undefined }}
            >
              <span className="flex items-center gap-1.5">
                <Icon className="hc-nav-icon h-6 w-6 flex-none" strokeWidth={active ? 2 : 1.8} aria-hidden />
                {active && <span className="hc-nav-label whitespace-nowrap text-sm font-bold">{label}</span>}
              </span>
            </Link>
          );
        })}
      </nav>
      {/* fila invisível para medir cada item com o nome (mesmo desenho do item ativo) */}
      <div ref={measureRef} aria-hidden className="pointer-events-none invisible fixed left-0 top-0 flex" data-testid="nav-measure">
        {items.map(({ to, label, icon: Icon }) => (
          <span key={to} className="flex h-14 items-center gap-1.5 px-4 text-sm font-bold">
            <Icon className="h-6 w-6 flex-none" strokeWidth={2} />
            <span className="whitespace-nowrap">{label}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
