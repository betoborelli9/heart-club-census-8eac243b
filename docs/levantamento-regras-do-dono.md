# Levantamento: regras do Heart Club × visual novo

Feito em 03/12/2026 na branch `design-novo`, comparando o código de agora com a última versão do Beto (`81933d2`, de 03/12).
Nada disto foi para o ar: a branch não foi enviada ao GitHub.

**Resumo:**
- Nenhum arquivo do servidor (`supabase/`) foi alterado e nenhuma tabela ou função nova foi criada no banco.
- Votar, escolher simpatia, criar perfil, indicar amigo e ocultar dados continuam gravando do mesmo jeito.
- Há **3 pontos em que o mockup voltou atrás numa decisão do Beto** e **1 regra que precisava ser confirmada com ele** (correção de dados) — confirmada em 06/12/2026 (seção 4).

---

## 1. Regras dele que continuam valendo (conferido no código)

| Regra | Como está |
|---|---|
| Um voto por pessoa no clube do coração (voto original) | Igual. A gravação do voto não mudou. |
| Simpatias: até 4, definitivas (não troca nem apaga) | Igual. A tela agora pergunta "Não dá para desfazer" antes de gravar, porque um toque gravava sem querer. |
| Quantidade de votos escondida até o censo passar de 10.000 (admin e master sempre veem) | Igual em todas as telas novas. Corrigido um furo: "Cidades mais fanáticas" mostrava números que revelavam votos para qualquer torcedor. |
| Logo original do Heart Club | Igual. O coração do mockup não foi usado. |
| 3 listras do time em todo cartão ou banner de clube | Igual, e estendido às telas novas. |
| Ponto de "jogo" no calendário só quando tem jogo | Igual, com teste. |
| Mapa de calor abre no mundo inteiro, com todos os clubes | Igual (decisão dele de 03/12). |
| Embaixador do time = quem tem mais indicados com voto confirmado; cada amigo conta 1 vez; prêmio só virtual | Igual (mesma função do banco). |
| Ranking aberto para todos; profissão é opcional | Igual (já era assim na versão dele). Raio-X libera com 30 respostas. |
| Dados do torcedor só são ocultados a pedido dele | Não mexemos. |
| Corrigir dados só do próprio clube do coração | Igual. |

## 2. Mudanças pequenas de comportamento (bom ele saber)

- **Início:** tocar num time de simpatia em "Seus clubes" troca o Início para aquele clube. É só para ver: o voto não muda.
- **Busca de clube:** abre a Página do clube. Antes trocava só metade do painel.
- **Embaixador:**
  - O nível (Recruta, Bronze 10, Prata 50, Ouro 100, Lenda 500) usa a mesma conta da disputa: só indicados com voto confirmado. Os números já estavam no código.
  - Os compartilhamentos voltaram a aparecer na aba **Convites** do Admin; a versão anterior da página tinha parado de registrar.
- **Corrigir dados:** só o que foi alterado é enviado. A barra de baixo some no celular nessa tela.

## 3. Mockup × decisões que o Beto já tinha tomado (ele precisa dizer qual vale)

1. **Palavra "link" na Entrada.** Em outubro ele pediu para tirar ("Votar com meu e-mail"). O mockup usa "receba um link por e-mail" e "Enviar link de acesso". Hoje está como o mockup; voltar é só trocar o texto.
2. **"Já votei · Entrar".** Tinha saído em outubro. O mockup trouxe de volta, e hoje está como o mockup.
3. **WhatsApp no Embaixador.** Na versão dele o Embaixador abre direto, sem pedir telefone. O mockup tem um cartão opcional "Avisos no WhatsApp". **Deixei desligado** até ele decidir: está pronto, mas só aparece se ele disser sim e a chave "Censo do Embaixador" do Admin estiver ligada.

## 4. Correção de dados do clube: decidida pelo dono em 06/12/2026

- Qualquer torcedor corrige os dados do **próprio** clube (cores, apelido, fundação, cidade, país, estádio, capacidade, nome curto, divisão, time feminino, rivais) — pelo botão "Corrigir dados" do banner do Início, da Ficha do clube ou do menu.
- A IA do Heart Club confere cada campo em várias fontes da internet (site oficial do clube, Wikipedia, Google, CBF/federações) e **só grava o que foi conferido**: `confirmed` grava a sugestão, `corrected` grava o valor encontrado nas fontes. Sugestão não confirmada (`rejected`) ou conferência indisponível (`unavailable`) **não grava nada** — fica só o registro.
- Rivais são a exceção deliberada: é a declaração do torcedor, entra na hora sinalizada (`user_override`).
- Tudo continua registrado em `club_corrections` para o Admin conferir (o Admin só mostra, sem botões de aprovar/desfazer).

Antes (22/05/2026 a 06/12/2026) a função `apply-club-correction` tinha o comentário "PERMISSÃO TOTAL AO TORCEDOR": gravava sempre a sugestão e a IA só deixava uma observação. Essa regra caiu com a decisão acima.
**Para valer em produção:** publicar a versão nova da edge function `apply-club-correction`.

## 5. Outras decisões pendentes

1. **Números de votos:** o mockup mostra a quantidade ("23 votos"). Segue a regra dele: porcentagem até 10.000 votos. Confirmar se continua.
2. **"Populares na sua região":** o app mostra os mais votados do **censo inteiro**, então o título ficou "Mais votados no censo". Para mostrar os populares da região é preciso criar isso no banco.
3. **Card "Voto registrado!":** na cor predominante do time do coração (decisão do dono em 06/12/2026) — vermelho no Vila Nova, nunca verde. O mockup trazia verde, mas vale a cor do clube.
4. **Ranking de embaixadores com abas Cidade · Estado · Brasil · Mundo** (mockup): hoje só existe a disputa dentro do time. Precisa de função nova no banco.
5. **Prata e Ouro:** o mockup diz "a definir"; o código tem 50 e 100.
6. **"BR", "Brasil" e "Brazil"** aparecem como países diferentes no mapa, porque os votos foram gravados com o nome escrito de jeitos diferentes. Arrumar exige corrigir os dados no banco.

## 6. Cuidados de ambiente

- **O ambiente local usa o banco de produção.** Por isso não apertamos Enviar, Adicionar, Votar nem Ativar avisos nos testes.
- Ao abrir o nível "Cidade" do mapa, o próprio site grava nomes de bairros numa tabela de apoio (`geo_neighborhood_cache`). Isso já existia, mas os testes locais também passaram por ali.
- Sugestão: um banco de teste separado, para testar tudo sem risco.
