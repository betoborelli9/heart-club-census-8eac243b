import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useUser } from "@/contexts/UserContext";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, ShieldAlert, ArrowLeft, Wrench, QrCode, Users, BarChart3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import AdminAuditTable from "@/components/admin/AdminAuditTable";
import AdminSympathyTable from "@/components/admin/AdminSympathyTable";
import AdminBIStats from "@/components/admin/AdminBIStats";
import AdminCorrectionsTable from "@/components/admin/AdminCorrectionsTable";
import AccessStats from "@/components/admin/AccessStats";
import PartnerMediaKit from "@/components/admin/PartnerMediaKit";
import WhatsAppCampaign from "@/components/admin/WhatsAppCampaign";
import IncompleteProfiles from "@/components/admin/IncompleteProfiles";
import PartnerRequests from "@/components/admin/PartnerRequests";
import NeighborhoodDominance from "@/components/admin/NeighborhoodDominance";
import SocioeconomicProfile from "@/components/admin/SocioeconomicProfile";
import AffinityEcosystem from "@/components/admin/AffinityEcosystem";
import PressReleaseGenerator from "@/components/admin/PressReleaseGenerator";
import RevenueTerminal from "@/components/admin/RevenueTerminal";
import BehavioralAudit from "@/components/admin/BehavioralAudit";
import FanaticCities from "@/components/ambassador/FanaticCities";
import ExecutiveReportButton from "@/components/admin/ExecutiveReportButton";
import ResetTestDataButton from "@/components/admin/ResetTestDataButton";
import ResetMyVoteButton from "@/components/admin/ResetMyVoteButton";
import RankingTextButton from "@/components/admin/RankingTextButton";
import AmbassadorsList from "@/components/admin/AmbassadorsList";
import AdminPending from "@/components/admin/AdminPending";
import AdminRemovals from "@/components/admin/AdminRemovals";
import { AdminAccessContext } from "@/contexts/AdminAccess";
import { isMasterEmail } from "@/lib/master";
import { canManage, isStaff } from "@/lib/staff";
import logo from "@/assets/logo.png";

/** Os painéis em 4 assuntos, para achar rápido. */
const GROUPS = [
  {
    id: "votos",
    label: "Votos",
    tabs: [
      { id: "pending", label: "Pendentes" },
      { id: "audit", label: "Todos os votos" },
      { id: "removals", label: "Apagados e resetados" },
      { id: "sympathy", label: "Simpatias" },
      { id: "corrections", label: "Correções de clube" },
      { id: "incomplete", label: "Cadastros incompletos" },
      { id: "behavior", label: "Comportamento" },
    ],
  },
  {
    id: "torcida",
    label: "Torcida",
    tabs: [
      { id: "bi", label: "Resumo" },
      { id: "access", label: "Acessos" },
      { id: "neighborhoods", label: "Bairros" },
      { id: "cities", label: "Cidades fanáticas" },
      { id: "socio", label: "Perfil socioeconômico" },
      { id: "affinity", label: "Afinidades" },
    ],
  },
  {
    id: "divulgacao",
    label: "Divulgação",
    tabs: [
      { id: "ambassadors", label: "Embaixadores" },
      { id: "whatsapp", label: "WhatsApp" },
      { id: "press", label: "Imprensa" },
    ],
  },
  {
    id: "parceiros",
    label: "Parceiros",
    tabs: [
      { id: "partners", label: "Pedidos" },
      { id: "mediakit", label: "Mídia Kit" },
      { id: "revenue", label: "Receita" },
    ],
  },
];

const Admin = () => {
  const navigate = useNavigate();
  const { user, profile, isLoading } = useUser();
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [pendingFixes, setPendingFixes] = useState(0);
  const [pendingVotes, setPendingVotes] = useState(0);
  const [tab, setTab] = useState("audit");
  const [toolsOpen, setToolsOpen] = useState(false);

  // Correções que a IA não confirmou: o número na aba avisa que há decisão esperando.
  useEffect(() => {
    if (!isAdmin) return;
    void supabase
      .from("club_corrections")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending")
      .then(({ count }) => setPendingFixes(count || 0));
    void Promise.resolve((supabase as any).rpc("admin_votos_pendentes"))
      .then((res: any) => setPendingVotes(Array.isArray(res?.data) ? res.data.length : 0))
      .catch(() => undefined);
  }, [isAdmin]);

  useEffect(() => {
    if (isLoading) return;
    if (!user) {
      navigate("/login");
      return;
    }
    // Entram: o fundador (master), "admin" e "gestor" (o gestor vê tudo e aprova votos, sem apagar).
    setIsAdmin(isStaff(user.email, profile?.role));
  }, [user, profile, isLoading, navigate]);

  if (isLoading || isAdmin === null) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="w-10 h-10 animate-spin text-primary" />
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-6 px-4">
        <div className="glass-card rounded-2xl p-12 text-center max-w-md">
          <ShieldAlert className="w-16 h-16 text-destructive mx-auto mb-4" />
          <h1 className="text-2xl font-black text-foreground mb-2">Acesso Restrito</h1>
          <p className="text-muted-foreground mb-6">
            Este painel é exclusivo para administradores do Heart Club.
          </p>
          <Button onClick={() => navigate("/dashboard")} className="btn-orange-gradient">
            <ArrowLeft className="w-4 h-4 mr-2" /> Voltar ao Dashboard
          </Button>
        </div>
      </div>
    );
  }

  const owner = isMasterEmail(user?.email);
  const manage = canManage(user?.email, profile?.role);
  const group = GROUPS.find((g) => g.tabs.some((x) => x.id === tab)) ?? GROUPS[0];
  const alert = (testId: string) =>
    pendingVotes > 0 && (
      <span className="ml-2 animate-pulse rounded-full bg-red-600 px-2 text-[12px] font-black leading-5 text-white" data-testid={testId}>
        {pendingVotes}
      </span>
    );
  const tool = "gap-1 border-primary/50 text-primary hover:bg-primary/10";

  return (
    <AdminAccessContext.Provider value={manage}>
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-50 border-b border-border bg-background/90 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 min-h-16 py-3 flex items-center justify-between flex-wrap gap-y-2">
          <div className="flex items-center gap-3">
            <img src={logo} alt="Logo" className="h-9 w-9 object-contain" />
            <span className="text-lg font-black italic">HEART CLUB</span>
            <span className="text-xs font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-full uppercase tracking-wider">
              Admin
            </span>
          </div>
          <div className="flex items-center gap-2 flex-wrap justify-end">
            <Button size="sm" variant="outline" className={tool} onClick={() => navigate("/admin/banner")} data-testid="admin-banner-btn">
              <QrCode className="h-4 w-4" aria-hidden /> Banner do clube
            </Button>
            <Button size="sm" variant="outline" className={tool} onClick={() => navigate("/admin/torcedores")} data-testid="admin-fans-btn">
              <Users className="h-4 w-4" aria-hidden /> Relatório dos torcedores
            </Button>
            <Button size="sm" variant="outline" className={tool} onClick={() => navigate("/admin/audiencia")} data-testid="admin-audience-btn">
              <BarChart3 className="h-4 w-4" aria-hidden /> Audiência por página
            </Button>
            <RankingTextButton />
            <ExecutiveReportButton days={30} />
            {owner && (
              <Button size="sm" variant="outline" className={tool} aria-expanded={toolsOpen} onClick={() => setToolsOpen((v) => !v)}>
                <Wrench className="h-4 w-4" aria-hidden /> Ferramentas
              </Button>
            )}
          </div>
        </div>
        {owner && toolsOpen && (
          <div className="border-t border-border" data-testid="admin-tools">
            <div className="max-w-7xl mx-auto flex flex-wrap justify-end gap-2 px-4 py-3">
              <Button size="sm" variant="outline" className={tool} onClick={() => navigate("/master/votos")}>
                Corrigir Votos
              </Button>
              <Button size="sm" variant="outline" className={tool} onClick={() => navigate("/master/perfil")}>
                Meu Perfil (Master)
              </Button>
              <Button size="sm" variant="outline" className={tool} onClick={() => navigate("/admin/votos-ficticios")}>
                Votos Fictícios
              </Button>
              <ResetMyVoteButton />
              <ResetTestDataButton />
            </div>
          </div>
        )}
      </header>

      <main className="max-w-7xl mx-auto px-4 py-6">
        <nav className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Assuntos do painel">
          {GROUPS.map((g) => (
            <Button
              key={g.id}
              variant="outline"
              aria-pressed={g.id === group.id}
              className={g.id === group.id ? "border-primary bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground font-black" : "font-bold"}
              onClick={() => setTab(g.id === "votos" && pendingVotes > 0 ? "pending" : g.tabs[g.id === "votos" ? 1 : 0].id)}
              data-testid={`group-${g.id}`}
            >
              {g.label}
              {g.id === "votos" && alert("pending-group")}
            </Button>
          ))}
        </nav>

        <Tabs value={tab} onValueChange={setTab} className="w-full">
          <TabsList className="bg-card border border-border mb-6 h-auto w-full flex-wrap justify-start gap-1 py-1">
            {group.tabs.map((x) => (
              <TabsTrigger key={x.id} value={x.id} className="data-[state=active]:bg-primary/15 data-[state=active]:text-primary font-bold">
                {x.label}
                {x.id === "pending" && alert("pending-votes")}
                {x.id === "corrections" && pendingFixes > 0 && (
                  <span className="ml-1.5 rounded-full bg-red-600 px-1.5 text-[11px] font-bold leading-4 text-white" data-testid="pending-fixes">
                    {pendingFixes}
                  </span>
                )}
              </TabsTrigger>
            ))}
          </TabsList>

          <TabsContent value="removals">
            <AdminRemovals />
          </TabsContent>

          <TabsContent value="pending">
            <AdminPending onCount={setPendingVotes} />
          </TabsContent>

          <TabsContent value="audit">
            <AdminAuditTable />
          </TabsContent>

          <TabsContent value="ambassadors">
            <AmbassadorsList />
          </TabsContent>

          <TabsContent value="sympathy">
            <AdminSympathyTable />
          </TabsContent>

          <TabsContent value="bi">
            <AdminBIStats />
          </TabsContent>

          <TabsContent value="access">
            <AccessStats />
          </TabsContent>

          <TabsContent value="neighborhoods">
            <NeighborhoodDominance />
          </TabsContent>

          <TabsContent value="socio">
            <SocioeconomicProfile />
          </TabsContent>

          <TabsContent value="affinity">
            <AffinityEcosystem />
          </TabsContent>

          <TabsContent value="revenue">
            <RevenueTerminal days={30} />
          </TabsContent>

          <TabsContent value="press">
            <PressReleaseGenerator />
          </TabsContent>

          <TabsContent value="mediakit">
            <PartnerMediaKit />
          </TabsContent>

          <TabsContent value="whatsapp">
            <WhatsAppCampaign />
          </TabsContent>

          <TabsContent value="partners">
            <PartnerRequests />
          </TabsContent>

          <TabsContent value="incomplete">
            <IncompleteProfiles />
          </TabsContent>

          <TabsContent value="behavior">
            <BehavioralAudit />
          </TabsContent>

          <TabsContent value="cities">
            <FanaticCities limit={30} />
          </TabsContent>

          <TabsContent value="corrections">
            <AdminCorrectionsTable onPending={setPendingFixes} />
          </TabsContent>
        </Tabs>
      </main>
    </div>
    </AdminAccessContext.Provider>
  );
};

export default Admin;
