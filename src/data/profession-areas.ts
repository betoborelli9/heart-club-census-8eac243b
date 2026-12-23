/**
 * [CAMINHO]: src/data/profession-areas.ts
 * [MÓDULO]: Profissões do censo, agrupadas por área. O torcedor escolhe na lista (sem texto livre, para não virar "professor",
 * "prof", "docente" como coisas diferentes). `alias` = outros jeitos de digitar a mesma profissão.
 * No banco, a função censo_area_profissao() põe também as respostas antigas (texto livre) nas mesmas áreas.
 */
import { searchKey } from "@/lib/search-key";

export const PROFESSION_AREAS = ["Educação", "Saúde", "Comércio", "Construção", "Transporte", "Tecnologia", "Agricultura", "Serviços", "Estudante", "Aposentado", "Outra"] as const;
export type ProfessionArea = (typeof PROFESSION_AREAS)[number];
export type Profession = { name: string; area: ProfessionArea; alias?: string };

const L: Record<Exclude<ProfessionArea, "Outra">, (string | [string, string])[]> = {
  Estudante: [["Estudante", "aluno aluna universitario faculdade escola estagiario"]],
  Aposentado: [["Aposentado(a)", "aposentada pensionista"]],
  Educação: [["Professor(a)", "professora prof docente educador educadora"], ["Pedagogo(a)", "pedagoga"], ["Diretor(a) de escola", "diretora coordenador escolar"], "Pesquisador(a)"],
  Saúde: [["Médico(a)", "medica doutor"], ["Enfermeiro(a)", "enfermeira"], "Técnico(a) de enfermagem", "Dentista", ["Farmacêutico(a)", "farmaceutica"], "Fisioterapeuta", "Nutricionista", ["Psicólogo(a)", "psicologa"], ["Médico(a) veterinário(a)", "veterinaria"], ["Cuidador(a)", "cuidadora idosos"], ["Educador(a) físico(a)", "personal trainer academia"]],
  Comércio: [["Vendedor(a)", "vendedora vendas"], ["Comerciante", "lojista dono de loja"], ["Empresário(a)", "empresaria"], ["Empreendedor(a)", "empreendedora"], "Representante comercial", "Gerente comercial", ["Operador(a) de caixa", "caixa"], ["Açougueiro(a)", "acougueira"], ["Corretor(a) de imóveis", "corretora imobiliaria"]],
  Construção: [["Pedreiro(a)", "obra servente"], "Arquiteto(a)", ["Engenheiro(a) civil", "engenharia"], "Eletricista", ["Pintor(a)", "pintora"], ["Encanador(a)", "bombeiro hidraulico"], "Marceneiro(a)", "Mestre de obras", ["Serralheiro(a)", "soldador"]],
  Transporte: [["Motorista", "motorista de onibus"], ["Motorista de aplicativo", "uber 99"], ["Caminhoneiro(a)", "caminhoneira carreteiro"], ["Entregador(a)", "entregadora ifood"], "Motoboy", "Taxista", "Piloto(a)"],
  Tecnologia: [["Programador(a)", "programadora desenvolvedor software ti"], ["Analista de sistemas", "ti informatica"], ["Técnico(a) de informática", "ti suporte"], ["Analista de dados", "ti"], ["Designer digital", "ux web"]],
  Agricultura: [["Agricultor(a)", "agricultora lavrador"], ["Produtor(a) rural", "fazendeiro produtora"], "Agrônomo(a)", ["Pecuarista", "gado"], ["Trabalhador(a) rural", "vaqueiro caseiro"], ["Pescador(a)", "pescadora"], ["Operador(a) de máquinas agrícolas", "tratorista"]],
  Serviços: [["Administrador(a)", "administradora"], ["Assistente administrativo", "auxiliar escritorio secretaria"], ["Advogado(a)", "advogada"], ["Contador(a)", "contadora contabilidade"], ["Bancário(a)", "bancaria banco"], ["Servidor(a) público(a)", "funcionario publico"], ["Policial", "policia pm delegado"], "Militar", ["Bombeiro(a)", "bombeira"], ["Segurança", "vigilante vigia"], ["Autônomo(a)", "autonoma"], ["Cabeleireiro(a)", "cabeleireira"], ["Barbeiro(a)", "barbearia"], ["Manicure", "esteticista"], ["Cozinheiro(a)", "cozinheira chef"], ["Garçom/Garçonete", "garcom"], ["Padeiro(a)", "confeiteira"], ["Diarista", "faxineira domestica"], ["Auxiliar de serviços gerais", "limpeza gari"], ["Zelador(a)", "porteiro"], "Recepcionista", ["Atendente", "telemarketing"], ["Mecânico(a)", "mecanica oficina"], ["Costureiro(a)", "costureira"], ["Gestor(a) de RH", "recursos humanos"], "Assistente social", ["Publicitário(a)", "marketing publicitaria"], ["Jornalista", "radialista imprensa"], ["Fotógrafo(a)", "videomaker fotografa"], ["Designer gráfico", "arte"], ["Músico(a)", "cantor musica"]],
};

export const PROFESSION_LIST: (Profession & { key: string })[] = Object.entries(L).flatMap(([area, items]) =>
  items.map((it) => {
    const [name, alias] = typeof it === "string" ? [it, ""] : it;
    // "Professor(a)" → "professor"; o alias já traz o feminino
    return { name, area: area as ProfessionArea, alias, key: searchKey(name.replace(/\([^)]*\)/g, "")) };
  }),
);

/** Busca sem acento por nome, jeito de falar ou área ("saude" lista as profissões da saúde). */
export function searchProfessions(query: string, limit = 6): Profession[] {
  const q = searchKey(query);
  if (q.length < 2) return [];
  const score = (p: (typeof PROFESSION_LIST)[number]) => {
    if (p.key.startsWith(q)) return 4;
    if (p.key.includes(` ${q}`)) return 3;
    if (` ${searchKey(p.alias || "")}`.includes(` ${q}`)) return 2;
    return searchKey(p.area).startsWith(q) ? 1 : 0;
  };
  return PROFESSION_LIST.map((p) => ({ p, s: score(p) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, limit)
    .map((x) => x.p);
}
