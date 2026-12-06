# O que mudou no Heart Club

Registro em português simples de cada mudança do design novo. Tudo isso está no ramo `design-novo` e **ainda não foi para o site**.

---

### Etapa 1 · Base do visual (03/12/2026)

> **Tela:** todas
> **O que mudou:** as letras do app. Títulos agora usam a fonte Barlow Condensed (alta, forte, em maiúsculas, sem itálico) e os textos usam a fonte Inter. As cores de fundo, cartões, bordas e o laranja passaram a seguir os valores exatos do design novo. Os botões laranja ficam com texto preto, como no design.
> **Por quê:** antes o app usava a fonte Verdana em itálico nos títulos, que dava cara de site antigo, e cada tela tinha cinzas um pouco diferentes.
> **Objetivo:** app com cara de produto premium e igual em todas as telas.
> **Onde ver:** em qualquer tela.
> **Testado:** sim. Os 684 testes que já existiam continuam passando.

> **Tela:** todas (preparação)
> **O que mudou:** as animações do design (botão afundando no toque, blocos entrando, números subindo) foram instaladas, mas só aparecem quando cada tela nova for montada com elas. Quem liga "reduzir movimento" no celular vê tudo parado.
> **Por quê / Objetivo:** todas as telas ganham o mesmo movimento, sem cada uma inventar o seu.
> **Testado:** os testes existentes continuam passando; os testes de movimento entram junto com cada tela.

**Ficou igual de propósito:** o logo do Heart Club (o original, em todos os lugares: topo, aba do navegador, ícone do app e imagens de compartilhamento). Também ficaram iguais as regras de voto, simpatia, ranking e admin, banco de dados e logins.

---

### Etapa 2 · Telas 01 (Entrada) e 02 (Confirmar voto), iguais ao mockup aprovado (03/12/2026)

> **Tela:** Entrada (`/entrar`)
> **O que mudou:** a tela ficou como no mockup. No topo aparecem o logo do Heart Club (o original), o idioma em pílula "PT" e "Passo 1 de 3". Depois vêm o título grande "QUAL É O TIME DO **SEU CORAÇÃO?**", a busca "Nome, apelido ou sigla do clube" e uma grade de 9 escudos (3 × 3). No celular há uma barra fixa embaixo com o botão "Votar no <Time>" e o link "Já votou? Entrar na sua conta". No computador são duas colunas: à esquerda o título e as 3 garantias (Grátis para sempre · Um voto por pessoa · Seus dados não são repassados), à direita um cartão com a busca, os escudos e o botão.
> **Por quê:** antes, tocar no escudo já abria o login. Agora o toque só **marca** o time (borda laranja e check) e o voto segue no botão. Isso evita votar errado por engano.
> **Objetivo:** primeira tela clara e convidativa, igual ao mockup aprovado.
> **Onde ver:** `/entrar`, no celular e no computador.
> **Testado:** sim. Os testes da Entrada foram atualizados para o fluxo novo e todos passam.

> **Tela:** Confirmar voto (mesma página, depois de tocar em "Votar no <Time>")
> **O que mudou:** botão voltar redondo, "Passo 2 de 3" e o cartão "SEU VOTO" **na cor do clube**, com escudo, nome grande e botão "Trocar time". Em seguida vêm "QUASE LÁ. CONFIRME QUE É VOCÊ", o botão branco "Continuar com Google", o campo de e-mail com borda laranja e o botão "Enviar link de acesso". Os Termos e "Seus dados nunca são repassados" ficam embaixo. No computador aparece também o cartão "Depois de confirmar" com os 3 passos. Quando o link é enviado, aparece um cartão verde "Link enviado para … Abra no mesmo aparelho." no lugar do aviso que sumia rápido.
> **Ficou igual:** como o voto é gravado (Google ou link por e-mail), o caminho pelo Instagram (Android e iPhone), o "Bem-vindo de volta", o e-mail guardado para o lembrete, o contador de passos e o teste do Master.
> **Testado:** sim.

> **Botão de sugestão (balão laranja):** no celular, nas telas de Entrada e Confirmar voto, ele cobria o botão de votar. Ali ele some só no celular. No computador e nas outras telas continua igual. Ganhou teste.

**Diferenças do mockup que precisam da decisão do dono:**
1. **"Populares na sua região" × "Mais votados no censo":** o mockup diz "Populares na sua região", mas o app mostra os **mais votados do censo inteiro**, não da região. Para não dizer algo que não é verdade, o título ficou "Mais votados no censo". Se o dono quiser os populares da região, isso precisa ser criado no banco.
2. **A palavra "link":** em outubro o dono pediu para tirar a palavra "link" da Entrada ("Votar com meu e-mail"). O mockup aprovado agora usa "ou receba um link por e-mail" e "Enviar link de acesso". Segui o mockup. Se o dono preferir sem "link", é só trocar o texto.
3. **"Já votei · Entrar":** tinha saído da tela em outubro. O mockup aprovado traz de volta ("Já votou? Entrar na sua conta" no celular e "Já votei · Entrar" no topo do computador). Segui o mockup.
4. **3 listras do time:** o cartão "Seu voto" leva as **3 listras diagonais** nas cores do time, como os banners do Painel, Ranking e Embaixador. Time bicolor repete a cor nas 3; tricolor e quadricolor mostram uma cor por listra. Foi pedido do dono; o mockup tinha só uma listra.
5. **Logo:** continua o logo original do Heart Club. O coração do mockup **não** foi usado, por decisão do dono.

---

### Etapa 3 · Tela 03 (Times de simpatia), igual ao mockup aprovado (03/12/2026)

> **Tela:** Times de simpatia (`/simpatias`, logo depois do voto)
> **O que mudou:** no topo ficam "Passo 3 de 3" e "Pular". Logo abaixo vem o card "Voto registrado! Você agora faz parte da torcida do <apelido>." na cor predominante do time do coração, com o escudo. Depois, o título "TIMES DE SIMPATIA", o aviso "Cada escolha é definitiva…", **4 vagas do mesmo tamanho** (preenchida com borda laranja e check; livre tracejada com o número), a busca "Buscar time de simpatia" e as "Sugestões" em lista (escudo, nome, cidade e "+ Adicionar"). No celular o botão "Ir para o meu painel" fica fixo embaixo. No computador são duas colunas, com "Ir para o meu painel" e "Pular por agora" ao lado.
> **Por quê:** como cada simpatia é **definitiva**, "Adicionar" agora pergunta antes de gravar: "Adicionar o Flamengo como simpatia? Não dá para desfazer." Antes, um toque já gravava. O aviso "Lealdade registrada!", que sumia rápido, saiu; a vaga preenchida já mostra que deu certo.
> **Ficou igual:** o limite de 4, a regra de que não dá para trocar nem apagar, o time do coração nunca aparecendo nas sugestões e o teste do Master sem gravar nada.
> **Testado:** sim. Ganhou testes novos: cancelar não grava; confirmar grava o mesmo nome de antes.

> **Nomes e cidades escritos certo (bugs #23 e #25):** nas telas novas, "Goias" aparece como **Goiás**, "Sao Paulo" como **São Paulo**, "Vasco DA Gama" como **Vasco da Gama**, e "Rio de Janeiro, Rio de Janeiro, Brazil" como **Rio de Janeiro, RJ**. Muda só o que aparece na tela: o nome gravado no banco e nos votos continua o mesmo. Também ficou pronta a função "1 voto / 2 votos" (bug #22) para as próximas telas. Tudo com testes.

**Decidido pelo dono (06/12/2026):** o card "Voto registrado!" usa a **cor predominante do time do coração** do torcedor — vermelho no Vila Nova, nunca verde. O estilo do card não mudou, só a cor.

---

### Etapa 4 · Barra de baixo, cabeçalho e rodapé (todas as telas), igual ao mockup (03/12/2026)

> **Celular:** a barra de baixo virou a cápsula do mockup. A página aberta aparece como uma pílula laranja com o nome; as outras mostram só o ícone. Atrás dela há um degradê leve, e o fim da página tem espaço livre para nada ficar escondido atrás da barra (bug #5).
> **Computador:** ganhou o cabeçalho do mockup. Tem o **logo original**, Início / Jogos / Ranking / Mapa de calor / Embaixador (a página aberta em laranja), a busca de clube (abre a página do clube, bug #11), o idioma, o sino e o círculo com as iniciais do torcedor.
> **Menu do torcedor (iniciais):** Notificações, Meus dados, Corrigir dados do clube, Enviar sugestão, Seja parceiro, Painel do administrador (só para admin) e Sair.
> **Botão flutuante de sugestão:** saiu, porque cobria nomes, notícias e o botão de votar (bug #6). "Enviar sugestão" agora fica no rodapé e no menu do torcedor, com o mesmo envio pelo WhatsApp oficial.
> **Corrigido junto:** na Página do clube, o item "Início" não aparecia marcado como página atual. Agora aparece.
> **Testado:** sim, 701 testes passando.

---

### Etapa 5 · Tela 04 (Início), igual ao mockup aprovado (03/12/2026)

> **Tela:** Início (`/dashboard`)
> **Ordem no celular:** topo (logo original · idioma · lupa · sino · iniciais) → "Boa tarde," + "TORCEDOR DO TIGRÃO" + cidade → hero do clube → Próximo jogo → Seus clubes → De olho nos rivais → Notícias do Tigrão → tabela do campeonato → Mais do seu clube.
> **No computador:** saudação; hero (2/3) e próximo jogo (1/3) lado a lado; a faixa "Seus clubes"; 3 colunas (rivais, notícias e tabela).
> **Hero do clube:** fundo na cor do time com as **3 listras** (regra do dono), "♥ CLUBE DO CORAÇÃO", o escudo, o nome grande, "Tigrão · Goiânia, GO · desde 1943 · Estádio… · capacidade · Time feminino: Sim/Não", 2 números, "Corrigir dados" (só no clube do coração) e "Perfil do clube" (abre a Página do clube). Enquanto carrega aparece um esqueleto, e não mais o cartão cinza "O manto está chegando…".
> **Próximo jogo:** "Goiano · Rodada 1", escudos, data grande, contagem em **dias / horas / min** e "Transmissão ainda não confirmada" (antes ficava "Onde assistir:" vazio). Ao vivo e escalações continuam com os cartões de antes.
> **Seus clubes:** coração (borda laranja) + simpatias + vaga "Adicionar". A vaga leva à tela de simpatias, que pede confirmação. Tocar num clube abre a página dele.
> **De olho nos rivais:** clube + 2 rivais com barras, a frase "Sua torcida está à frente do maior rival" e "Convidar torcedores" (o mesmo convite de antes).
> **Notícias:** 3 manchetes, "Ver todas" e "Só fontes oficiais".
> **Tabela:** só os times do radar (seu clube, o próximo adversário e os rivais), com J e P. "Tabela" abre a tabela completa na Página do clube.
> **Busca de clube:** agora abre a **Página do clube** (bug #11). Antes, ela trocava só metade do painel sem avisar.
> **Nada sumiu:** palpite, chances, últimos jogos, mapa da torcida, temporada e "complete seu perfil" ficaram em "Mais do seu clube". Os alertas do Master, a consulta de outro clube (só para o Master), o painel de testes e os atalhos do parceiro continuam. "Sair" e "Corrigir dados do clube" estão no menu das iniciais.
> **Testado:** sim, 718 testes passando (17 novos para o Início).

**Para o dono decidir:**
1. **Números de votos:** o mockup mostra "23 votos no censo" e "23 / 12 / 11" nos rivais. Pela **regra do dono** (sem quantidade de votos até o censo passar de 10.000), o torcedor vê **porcentagem** ("21% dos votos do censo", "50% / 26% / 24%") e a frase sem número. Ao passar de 10.000 votos, os números aparecem sozinhos, como no mockup. Admin e Master já veem os números.
2. **Faixa de dados do clube (cores, time feminino, competições):** saiu do Início, como manda o design. Vai para a Página do clube (próxima tela), que também terá o "Corrigir dados". **Atualização (06/12/2026):** decisão do dono — capacidade do estádio e time feminino voltaram ao banner do Início, com o botão "Corrigir dados" ao lado de "Perfil do clube"; a correção só grava após a IA conferir em fontes da internet (ver `docs/levantamento-regras-do-dono.md`, seção 4). **Restauração funcional (06/12/2026, conferência contra o `81933d2`):** sem segundo botão no voto (tocar no clube já abre Google/link por e-mail na mesma tela, como no site antigo); cores de qualquer clube no cartão "Seu voto" via `useTeamPalette` com enriquecimento; login do Google de volta ao caminho do Supabase (o direto ficou desligado); ranking do Dashboard sem corte de 200 (migration `20261206130000_ranking_sem_corte_200.sql` — precisa publicar no banco para valer); país unificado no ranking (BR/Brasil/Brazil contam como um só Brasil, migration `20261206140000_pais_canonico_ranking.sql` — idem); casamento canônico de nome de clube nas cores (ex.: "Goiânia Esporte Clube" × "Goiânia" no cadastro/enriquecimento).

---

### Etapa 6 · Tela 05 (Jogos), igual ao mockup aprovado (03/12/2026)

> **Tela:** Jogos (`/jogos`)
> **Ordem:** "JOGOS" + "Nenhum ao vivo" (ou "N ao vivo" em vermelho, que filtra só os jogos ao vivo) + lupa no celular → chips **Vila Nova · Simpatias (com os escudos) · Todos** → mês + semana de **domingo a domingo** em cartões (hoje em laranja) com **ponto laranja** nos dias de jogo do seu time e **ponto branco** nos de simpatia + legenda → jogos do dia escolhido → **PRÓXIMOS JOGOS** (cartão grande do próximo, com estádio e "Transmissão a confirmar", e as linhas "R2 · Sáb, 09/01 · 16:00" com **Casa/Fora**) → "Ver os N jogos do Vila Nova" (abre a Página do clube).
> **No computador:** a semana inteira em 8 colunas, setas para a semana anterior e a próxima, o dia à esquerda e os próximos jogos à direita.
> **No celular:** a faixa de dias rola sozinha até o dia escolhido, e "Calendário" abre o calendário do aparelho para escolher qualquer data.
> **Dia sem jogo (bug #20):** em vez de só "Sem jogos neste dia", aparece "SEM JOGOS HOJE", depois "O próximo jogo do Vila Nova é na quarta, 06/01, às 16:00." e o botão **"Ir para 06/01"**, que leva até o dia, mesmo que seja em outra semana.
> **Próximos jogos completos:** além do calendário do campeonato, a tela usa a mesma agenda do time que o Início usa. Assim os jogos do Goiano de janeiro já aparecem, mesmo antes de o calendário do campeonato ser atualizado.
> **Busca:** a lupa abre a busca de clube em tela cheia, e escolher um clube abre a Página do clube (bug #11), igual ao Início.
> **Nada sumiu:** jogos ao vivo com minuto e placar, "Fim", adiado/cancelado, puxar para atualizar, deslizar para trocar de dia, atualização sozinha, o aviso de clube consultado com "Meu clube" e o atalho **"Tabela e chances"** de cada campeonato. A tabela completa, que era uma aba aqui, continua na Página do clube (aba Chances), como pede o design.
> **Testado:** sim, 723 testes passando (19 para a tela Jogos).

### Etapa 7 · Tela 06 (Página do clube), igual ao mockup aprovado (03/12/2026)

> **Tela:** Página do clube (`/clube/:id`)
> **Topo:** faixa na cor do clube com as 3 listras, voltar, "Seu clube do coração" (ou "Ir para o meu clube"), lupa, escudo, nome, "Goiano 2027 · 1ª divisão", estádio, placar da temporada (Pontos, Jogos, Vitórias, Empates, Derrotas, Saldo) e aproveitamento.
> **Abas:** Jogos · Chances · Simular · Elenco. Na barra de baixo, a Página do clube agora acende "Jogos".
> **Aba Jogos:** filtros Todos / Próximos / Jogados, cartão do **próximo jogo**, lista **TEMPORADA** com Casa/Fora e V/E/D, e a **FICHA DO CLUBE** (cores, apelido, fundação, cidade, estádio com capacidade, competições, time feminino e "Corrigir"). No computador, a coluna da direita mostra **Chances no Goiano** e **Quanto falta** acima da ficha, como no mockup.
> **Aba Chances:** aviso de começo de campeonato, cartão "CHANCES NO GOIANO" com "Como calculamos", 3 números (Pontos, Posição, Jogos) e barras: **Passar para os playoffs (top 8)**, **Ficar na 1ª divisão**, **Ser campeão**, **Cair para a 2ª divisão**. Depois "QUANTO FALTA" (pontos que costumam ser necessários para cada objetivo).
> **Nomes em inglês corrigidos:** o campeonato vinha com uma faixa "Goiano (Relegation)" do 1º ao 11º, que aparecia como "Goiano (Relegation) ou melhor". Era só o "não cair", que agora aparece como "Ficar na 1ª divisão" (Chances) e "Escapar do rebaixamento" (Simular). Playoff de rebaixamento de verdade (ex.: 16º da Bundesliga) continua aparecendo.
> **Aba Simular:** cartão "Com os seus placares" com a posição em laranja, "Sem placares: 8º" e Limpar; chips Próxima rodada / Só meu clube / Todos; jogos por rodada com caixas de placar, e o **jogo do seu clube** em destaque. Sem placar nenhum, a posição mostrada é a do modelo (antes podia aparecer um número diferente do "Sem placares"). Nada é gravado no servidor: os placares ficam só no aparelho, como antes.
> **Aba Elenco:** técnico, jogadores por posição com foto, idade, número e selo NOVO, e chegadas/saídas, no estilo novo.
> **Nada sumiu:** resumo das chances, "Onde pode terminar", tabela provável, jogos que faltam com força do adversário, todos os clubes, play-off, tabela do simulador e "final provável".
> **Testado:** sim, 730 testes passando.

### Etapa 8 · Tela 07 (Ranking), igual ao mockup aprovado (03/12/2026)

> **Tela:** Ranking (`/ranking`, `/stats`)
> **Ordem:** "RANKING" + "Quem tem a maior torcida no censo." → recortes **Global · País · Estado · Cidade · Bairro** (no computador, à direita do título) → topo na cor do clube com as 3 listras: escudo, selo, **#N**, "NO RANKING DO BRASIL", "13% dos votos do Heart Club", subida na semana e **Convocar a tropa** → lista **RANKING DO BRASIL** (com a explicação do %) → "Ver os N clubes" → **RAIO-X DA TORCIDA** → **PRÓXIMAS METAS**.
> **No computador:** 3 colunas (topo + metas · lista · Raio-X), como no mockup.
> **Correções pedidas:** empate aparece com a **mesma posição** e "empate" (antes: #2, #3, #4); "1 voto" no singular; nomes com acento ("Goiás"); o selo muda conforme a posição: **Domínio absoluto** só para o 1º sozinho, **No pódio** para 2º e 3º (e 1º empatado), **Na briga** para os demais.
> **Pódio:** saiu, porque o mockup mostra uma lista só, desde o 1º. Os 3 primeiros continuam no topo da lista.
> **Regra dos 10.000 votos mantida:** o torcedor vê só porcentagem e posição. O número de votos, o "+1 nas últimas 24 h", o "+7 na semana" e o "O 2º lugar está a N votos" só aparecem para admin/master ou depois de 10.000 votos. Sem números, as metas usam porcentagem ("Ele tem 25% dos votos; vocês, 13%").
> **Raio-X:** "23 de 30 torcedores · Faltam 7", 4 quadros travados com "Libera com 30" e o botão **Convidar 7 torcedores**. Quando libera, mostra gênero, idade, profissões e redutos, como antes.
> **Nada sumiu:** Coração | Simpatia (agora dentro da lista), escolha do país/estado/cidade, clube pesquisado (lupa no celular; "Voltar ao clube do coração"), total geral só para o dono, censo de bairros no recorte Cidade e a meta "Veja o ranking do seu bairro". O cabeçalho antigo, que aparecia repetido embaixo do novo, saiu.
> **Para o dono olhar:** a lista de países mostra "BR" e "Brasil" como países diferentes (e às vezes "Brazil"). Isso vem dos votos gravados com o nome escrito de jeitos diferentes, e o ranking do Brasil fica dividido. Não mexi nos dados.

### Etapa 9 · Tela 08 (Mapa de calor), igual ao mockup aprovado (03/12/2026)

> **Tela:** Mapa de calor (`/mapa-calor`)
> **Ordem:** "MAPA DE CALOR" + "Cada voto marca país, estado e cidade. Veja onde a torcida é mais forte." → **Vila Nova / Todos os clubes** (com o escudo) → **Mundo · Brasil · Estado · Cidade** → mapa → 3 números → "Ver votos em uma cidade" → lista (**PAÍSES**, Estados, Cidades ou Bairros).
> **Mapa:** cartão **MAIOR CONCENTRAÇÃO** no canto (ex.: "GOIÁS · depois, Distrito Federal"), botões **+ e −**, legenda **Menos ▬ Mais** e a escala de cores do mapa de calor (`src/lib/heat-scale.ts`): sem voto = cor natural do mapa; 1 voto já pinta no tom mais claro e vai escurecendo a cada voto a mais (regra do dono, restaurada do site antigo em 06/12/2026 — o mockup tinha invertido: escuro = poucos, claro = muitos). Zoom pela roda do mouse (como antes), pelos botões **+ e −** ou com dois dedos no celular, e um botão para **centralizar** o mapa de novo no lugar aberto (mundo, país, estado ou cidade).
> **Mundo · Brasil · Estado · Cidade:** levam o torcedor ao país, ao estado e à cidade dele (os dados do cadastro). Clicar no mapa ou na lista continua descendo para qualquer outro lugar, e o caminho aparece embaixo ("Mundo › Brasil › Goiás › Goiânia").
> **3 números:** o **1º lugar** em %, quantos lugares têm votos (países/estados/cidades/bairros) e o **lugar top** (BR, GO…). O total de votos só aparece para admin/master ou depois de 10.000 votos.
> **Correções pedidas:** "BRAZIL" → **Brasil** (nomes de país em português, com a sigla); a lista usa sempre os mesmos dados do mapa (o mesmo filtro de clube); no celular, o mapa-múndi abre com o Brasil inteiro na tela.
> **Abertura:** o mapa continua abrindo no **mundo inteiro, com todos os clubes**, como o seu pai decidiu (03/12). O mockup mostra aberto no Brasil e no Vila Nova; para mudar, é só ele pedir.
> **Nada sumiu:** busca de outro clube (lupa), "Quem manda no mundo?", ver votos em uma cidade, clubes mais votados na cidade, "Defenda Goiânia!" com Chamar a tropa, pedido de confirmar o endereço e do bairro. O cabeçalho antigo (com "Voltar ao Dashboard" e Sair) e o aviso que repetia o subtítulo saíram: a navegação e o Sair ficam no cabeçalho novo.

### Início: tocar numa simpatia troca o Início para ela (03/12/2026)

> Em **Seus clubes**, tocar num time de simpatia não abre mais a aba de Jogos: o Início inteiro passa a mostrar aquele clube (cartão grande com o selo **Simpatia**, próximo jogo, rivais, notícias, tabela). Tocar no time do coração volta. É só exibição: o voto não muda e as outras telas continuam no clube do coração. O "Perfil do clube" no cartão continua abrindo a Página do clube.
> O nome grande do clube agora diminui para caber inteiro ("PALMEIRAS" em vez de "PALMEIRA / S").

### Mapa de calor: QA da navegação (03/12/2026)

> **Problema relatado:** ao sair de um nível e voltar, o mapa dava zooms sem sentido.
> **Causa:** o mapa era destruído e criado de novo a cada nível. Além disso, duas peças mexiam na câmera ao mesmo tempo, e a trava da região anterior continuava ligada durante o voo para a nova.
> **Agora:** o mapa é um só. Cada troca (Mundo · Brasil · Estado · Cidade, clique no mapa ou no caminho "Mundo › Brasil › Goiás") é **um único voo suave** até o lugar. Medido no navegador: um movimento por troca, em qualquer ordem, inclusive Mundo → Cidade direto. A trava da região só liga quando o voo chega e deixa afastar 2 níveis.
> **Corridas corrigidas:** a resposta atrasada do contorno do país puxava o mapa de volta ao Brasil depois de ele já estar em Goiás. Os números do estado também apareciam na lista de "Bairros" quando se ia direto para a Cidade. Respostas antigas agora são descartadas.
> **Países com territórios longe:** França, EUA e Noruega enquadram a parte principal (antes o mapa voava para o meio do oceano por causa da Guiana Francesa, do Alasca e de Svalbard). Os nomes de todos os países aparecem em português (França, Estados Unidos…).
> **"Estado top":** mostra o nome inteiro ("Goiás") em vez da sigla "GO", que na fonte do título parecia "60".

### Etapa 10 · Tela 09 (Embaixador), igual ao mockup aprovado (03/12/2026)

> **Tela:** Embaixador (`/embaixador`; `/embaixadores` e `/painel-embaixador` levam para ela).
> **Ordem:** "EMBAIXADOR" + "Traga torcedores para o Vila Nova e suba de nível." → **Seu nível** (Recruta → Bronze 10 → Prata 50 → Ouro 100; depois do Ouro aparece a Lenda 500, a escada que já existia no código) → 3 números (**amigos convidados**, **votos confirmados**, **% que votou pelo link**) → **Convide torcedores** (link + Copiar, mensagem pronta, WhatsApp, Telegram, **Stories**, mais opções) → **Avisos no WhatsApp** (opcional, com "Agora não") → **Ranking de embaixadores** → **Atividade** → "Tem um negócio? Anuncie para a torcida do Tigrão" (abre Seja parceiro). No computador: 2 colunas.
> **Nível de uma fonte só (bug #12):** o nível conta os mesmos indicados da disputa pelo posto (só voto confirmado; cada amigo conta uma vez). As telas não divergem mais.
> **Stories:** gera uma imagem na cor do time, com as 3 listras, o logo do Heart Club e o link. No celular ela vai pelo menu de compartilhar (o torcedor escolhe Instagram → Stories); no computador, é baixada.
> **Avisos no WhatsApp (mockup):** pronto, mas **desligado** até o dono decidir. Na versão dele o Embaixador abre direto, sem pedir telefone (ver `docs/levantamento-regras-do-dono.md`).
> **Regra que não mudou:** o Embaixador do time é quem tem mais indicados com voto confirmado. O banner com as 3 listras mostra quem está no posto, quantos indicados tem e há quantos dias; embaixo vêm o top 5 e "faltam N para você virar o embaixador".
> **Registro de compartilhamentos voltou:** copiar o link, WhatsApp, Telegram, Stories e o menu de compartilhar voltam a alimentar a aba **Convites** do Admin (a versão anterior da página tinha parado de registrar).
> **Cidades mais fanáticas:** visual novo. A densidade (que revela quantos votos a cidade tem) só aparece para admin/master ou depois de 10.000 votos, como manda a regra do dono; antes aparecia para todo mundo.
> **Para o dono decidir:** o mockup tem abas **Cidade · Estado · Brasil · Mundo** no ranking de embaixadores. Hoje o banco só calcula a disputa dentro do time. Para ter as abas é preciso uma função nova no banco (não foi criada, para não mexer no banco de produção). Também falta definir se Prata e Ouro continuam em 50 e 100, já que o mockup diz "a definir".

### Etapa 11 · Tela 10 (Corrigir dados), igual ao mockup aprovado (03/12/2026)

> **Tela:** Corrigir dados (`/correcao`).
> **Ordem:** voltar + "CORRIGIR DADOS" + escudo + nome do clube → aviso → cards **Cores oficiais** (amostras; toque numa cor para trocar por código ou nome, ou escolha na paleta; "Adicionar" até 4 cores), **Clube**, **Estádio**, **Competição** (com "Tem time feminino"), **Rivais** (chips com escudo e X + "Adicionar rival") → barra **Cancelar** + **Enviar N correção(ões)**. No computador, um menu de seções à esquerda acompanha a rolagem.
> **Comportamento:** os campos já vêm com o valor atual. O que foi alterado fica com borda laranja e "Alterado · antes 11.788", e o botão conta as alterações (sem alteração, fica "Nada alterado"). Cancelar desfaz tudo; sem alterações, volta ao Início. O país aparece em português ("Brasil") sem virar correção.
> **Regra (não mudou):** só o clube do coração; tudo vai para a mesma função de antes (`apply-club-correction`), com os mesmos campos e a mesma regra de cores (código ou nome).
> **Texto corrigido para dizer a verdade:** o mockup dizia "Toda sugestão é conferida antes de entrar no app", mas o código **aplica na hora**. A IA só deixa uma observação, sem bloquear, e cada mudança fica registrada no painel do Admin. A tela antiga também se contradizia. Agora o aviso diz: "A correção entra no app na hora e fica registrada para a equipe conferir". Se o seu pai quiser que passe por aprovação antes, é uma mudança de regra a decidir.
> **Celular:** a barra de navegação de baixo some nesta tela, como no mockup, porque a barra Cancelar/Enviar ocupa o pé.

### Início: "Mais do seu clube" saiu; barra de baixo com pílula deslizante (03/12/2026)

> **Por quê:** o grupo "Mais do seu clube" juntava cartões que o Beto colocou no Painel em 02/12 e que o mockup não tem. Eles repetiam outras telas e deixavam o Início comprido.
> **Para onde foi cada um (nada sumiu):**
> - Palpite, chance de vitória e últimos 5 jogos ficam **dentro do cartão Próximo jogo**, que é o assunto deles.
> - Mapa da torcida: já é a aba **Mapa de calor**.
> - Temporada (vitórias, aproveitamento, gols): está na **Página do clube** ("Perfil do clube").
> - "Complete seu perfil": continua no fim do Início, no visual novo. Só aparece com a chave do Admin ligada e para quem ainda não respondeu.
> **Para o dono:** se ele quiser o mapa ou a temporada de volta no Início, é só pedir.
> **Barra de baixo do celular:** a pílula laranja desliza até o item tocado, o nome aparece suave, o ícone dá um pulinho e o Android vibra de leve. Com "reduzir movimento" ligado no celular, nada anima.
> **Abas e menu do computador:** o fundo do item ativo desliza até o novo (menu do topo, Ranking, Mapa de calor, Página do clube).
> **Troca de tela:** o conteúdo novo aparece suave (só opacidade). Enquanto a tela carrega, a rodinha só surge se demorar mais de meio segundo.
> **Cartões grandes:** sobem e aparecem em cascata quando entram na tela (cartão dentro de cartão e modais ficam de fora).

## Últimas telas no visual novo (03/12/2026)

Mesmo funcionamento de antes em todas — só o visual mudou (cada uma ganhou teste que confere isso).

- **Notícias:** saiu o cabeçalho antigo que aparecia duplicado; voltar + título; clubes em botões como em Jogos; notícia em destaque na cor do time com as 3 listras; no computador, 2 colunas.
- **Notificações:** as 4 chaves com ícone e o botão "Ativar no navegador" em cartões. Interruptor novo (laranja, bolinha branca), usado também no Corrigir dados.
- **Privacidade e Termos:** o texto jurídico é exatamente o mesmo; agora num cartão de leitura confortável e, no computador, com um índice das seções ao lado.
- **Gerenciar meus dados:** mesmos e-mails ao DPO e o mesmo pedido de ocultação, sempre com "Tem certeza?" antes.
- **Página 404:** estava em inglês; agora em pt/en/es, com o logo e o botão "Voltar ao início".
- **Nomes cortados no celular:** em Jogos o nome do time pode usar 2 linhas ("Aparecidense" inteiro); no Ranking o "· empate" desce para a linha de baixo ("Vasco da Gama", "Goiatuba EC" inteiros).
