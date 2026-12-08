import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useUser } from "@/contexts/UserContext";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, ShieldAlert, ArrowLeft } from "lucide-react";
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
import logo from "@/assets/logo.png";

const Admin = () => {
  const navigate = useNavigate();
  const { user, profile, isLoading } = useUser();
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [pendingFixes, setPendingFixes] = useState(0);

  // Correções que a IA não confirmou: o número na aba avisa que há decisão esperando.
  useEffect(() => {
    if (!isAdmin) return;
    void supabase
      .from("club_corrections")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending")
      .then(({ count }) => setPendingFixes(count || 0));
  }, [isAdmin]);

  useEffect(() => {
    if (isLoading) return;
    if (!user) {
      navigate("/login");
      return;
    }
    // Acesso liberado para admins OU para o fundador (master), independente
    // do valor de profile.role — evita travar o dono do projeto.
    const isMaster = user.email?.toLowerCase() === "betoborelli9@gmail.com";
    if (profile?.role === "admin" || isMaster) {
      setIsAdmin(true);
    } else {
      setIsAdmin(false);
    }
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

  return (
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
            <RankingTextButton />
            <ExecutiveReportButton days={30} />
            {user?.email === "betoborelli9@gmail.com" && (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1 border-primary/50 text-primary hover:bg-primary/10"
                  onClick={() => navigate("/master/votos")}
                >
                  🛠 Corrigir Votos
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1 border-primary/50 text-primary hover:bg-primary/10"
                  onClick={() => navigate("/master/perfil")}
                >
                  👤 Meu Perfil (Master)
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1 border-primary/50 text-primary hover:bg-primary/10"
                  onClick={() => navigate("/admin/votos-ficticios")}
                >
                  🧪 Votos Fictícios
                </Button>
                <ResetMyVoteButton />
                <ResetTestDataButton />
              </>
            )}
            <Button variant="ghost" size="sm" onClick={() => navigate("/dashboard")}>
              <ArrowLeft className="w-4 h-4 mr-1" /> Dashboard
            </Button>
          </div>

        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8">
        <Tabs defaultValue="audit" className="w-full">
          <TabsList className="bg-card border border-border mb-8 h-auto flex-wrap justify-start gap-1 py-1">
            <TabsTrigger value="audit" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              🔍 Auditoria de Votos
            </TabsTrigger>
            <TabsTrigger value="sympathy" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              💛 Simpatias
            </TabsTrigger>
            <TabsTrigger value="bi" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              📊 BI & Estatísticas
            </TabsTrigger>
            <TabsTrigger value="access" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              📈 Acessos
            </TabsTrigger>
            <TabsTrigger value="neighborhoods" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              🗺️ Bairros
            </TabsTrigger>
            <TabsTrigger value="socio" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              💼 Perfil Socioeconômico
            </TabsTrigger>
            <TabsTrigger value="affinity" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              🕸️ Afinidades
            </TabsTrigger>
            <TabsTrigger value="revenue" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              💵 ROI Terminal
            </TabsTrigger>
            <TabsTrigger value="press" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              📰 Imprensa
            </TabsTrigger>
            <TabsTrigger value="mediakit" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              🤝 Mídia Kit
            </TabsTrigger>
            <TabsTrigger value="whatsapp" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              📣 WhatsApp
            </TabsTrigger>
            <TabsTrigger value="partners" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              🤝 Parceiros
            </TabsTrigger>
            <TabsTrigger value="incomplete" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              📋 Cadastros Incompletos
            </TabsTrigger>
            <TabsTrigger value="behavior" className="data-[state=active]:bg-yellow-500 data-[state=active]:text-black">
              ⚠ Auditoria Comportamental
            </TabsTrigger>
            <TabsTrigger value="cities" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              🔥 Cidades Fanáticas
            </TabsTrigger>
            <TabsTrigger value="corrections" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              📝 Correções
              {pendingFixes > 0 && (
                <span className="ml-1.5 rounded-full bg-red-600 px-1.5 text-[11px] font-bold leading-4 text-white" data-testid="pending-fixes">
                  {pendingFixes}
                </span>
              )}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="audit">
            <AdminAuditTable />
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
  );
};

export default Admin;
