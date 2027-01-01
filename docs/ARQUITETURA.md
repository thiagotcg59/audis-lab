# Arquitetura do Audis Lab

Este documento descreve o código como ele está neste projeto. Os nomes curtos (`W`, `re`, `ot`…) vêm do compilador e são os nomes reais no código; a tabela mais abaixo traduz os principais.

## Visão geral

- App de página única em React 18, sem servidor próprio. Roda dentro de um artefato do claude.ai.
- Navegação por *hash*: `#/material?topico=...`. A rota é o caminho; os parâmetros vêm depois de `?`.
- Todo acesso externo passa por `window.claude.use(nome)`, entregue pelo claude.ai:
  - `db`: banco de documentos JSON (limite de 256 KiB por documento).
  - `sample`: chamadas ao Claude, com a conta de quem está usando.
  - `assets`: arquivos enviados (imagens do Quadro), servidos em `/_blob/<id>`.
  - `downloads`: salvar um arquivo no aparelho (cópia do acervo).
- No modo local, `dev/claude-shim.js` implementa essas quatro capacidades sobre `dev/server.mjs`.

## Como o código é montado

`scripts/build.mjs` concatena, nesta ordem:

1. `src/00-vendor.js`
2. `src/10-nucleo-1.js`
3. `src/modulos/*.js` em ordem alfabética
4. `src/apresentacoes/*.html`, cada uma como texto: as prontas numa chamada a `__apPronta` e `_motor.html` em `__apMotor` (módulo 46)
5. `src/90-nucleo-2.js`

O resultado é **um único arquivo dentro de uma função** (`(() => { ... })()`), aberta em `00-vendor.js` e fechada em `90-nucleo-2.js`. Consequências:

- Nenhum arquivo de `src/` funciona sozinho. Não há `import` nem `export`.
- Tudo compartilha o mesmo escopo. Um módulo usa funções do núcleo pelo nome, e o núcleo usa componentes dos módulos (as rotas em `90-nucleo-2.js` apontam para `__RXW`, `__FC`, `__CQ`…).
- Declarações `function` valem no arquivo todo. Já `var x = ...` só tem valor depois da linha em que aparece, então a ordem dos arquivos importa para constantes.
- Cada arquivo contém declarações inteiras, mas nenhum abre ou fecha a função sozinho. Depois de renomear, criar ou reordenar arquivos, confira com `npm run check`.

## O que há em cada arquivo do núcleo

`src/10-nucleo-1.js` (as posições são aproximadas e mudam conforme o arquivo é editado; procure pelo nome):

| Trecho | Conteúdo |
|---|---|
| início | utilitários de texto e data (`Z`, `Ae`, `ot`), missões (`mo`, `Js`), árvore do material (`Zb`, `Ee`) |
| `al = class` | **o serviço**: todas as operações sobre o acervo (lista abaixo) |
| depois do serviço até `Jr = class` | biblioteca de validação de esquemas (zod) e o esquema do acervo (`pB`) |
| `ih = class` | armazenamento por HTTP de uma versão antiga com servidor e login. **Não é usado** |
| `sh = class` | **armazenamento em uso**: grava o acervo no `db` do artefato, em páginas |
| `fh = class`, `JD`, `W` | montagem do pedido de análise para colar numa conversa com o Claude (`fh`) e o provedor React que entrega `{ state, service }` (`JD`, lido com `W`) |
| ícones (`G("...")`), `rO` | ícones e a moldura do app: barra lateral, itens de menu, topo |
| `MC` | tela Missões do dia |
| `ZB`, `kO`, `$O` | análise de questão colada: ferramentas dadas ao Claude, chamada e validação |
| `ZC` | tela Hoje |
| `OO`, `DO`, `MO`, `e0`, `tM`, `VO`, `ZO` | peças do Material: árvore, classificar seção, lixeira, texto com grifos, explicação e anotação de um grifo |

`src/90-nucleo-2.js`:

| Nome | Conteúdo |
|---|---|
| `t0` | tela Material (abas Completo, Revisão, Visual, Quadro) |
| `a0` | tela Meus Erros (o caderno) |
| `i0` | tela Professor |
| `c0` | tela Desempenho |
| `g0` | tela Adicionar / Trazer questão do TEC |
| `h0` | tela de foco (`/foco`) |
| `wM`, `C3` | tabela de rotas e o roteador; no fim, `createRoot(...).render(...)` |

### Rotas

| Rota | Componente | Observação |
|---|---|---|
| `/` | `ZC` | Hoje |
| `/missoes` | `__PLW` | abas: Missões do dia (`MC`) e Plano da semana (`__PL`, com `?aba=semana`) |
| `/material` | `t0` | `?topico=<id>`, `?subtema=<chave>`, `?trilha=1`, `?quadro=1` |
| `/erros` | `__RXW` | abas: caderno (`a0`) e Raio-X (`__RX`, com `?aba=raiox`); `?treinar=<tipo>&n=<qtd>` abre o treino |
| `/flashcards` | `__FC` | |
| `/mapas` | `__MP` | `?m=<id>` abre um mapa |
| `/teoria` | `__TE` | `?m=<id do mapa>` abre o documento do assunto |
| `/ciclo` | `__CI` | quadro do ciclo de estudos |
| `/edital` | `__ED` | visão geral do edital: um quadro por assunto, que abre a página do assunto |
| `/cronograma` | `__CR` | o que estudar em cada dia até a prova |
| `/rapido` | `__LBRapido` | estudo de 5 minutos, aberto pelo lembrete (`m`, `p`, `r`: mapa, página e ramo) |
| `/assunto` | `__AS` | `?a=<id do assunto>`: página do assunto, com o mapa mental já aberto no centro e o resto (teoria, TEC, PDFs, Material, Ciclo, áudio) em cartões ao lado. No menu, conta como Edital |
| `/pdf` | `__PF` | `?a=<id do assunto>&p=<id do PDF>`: leitor do PDF e conversa com o Claude. No menu, conta como Edital |
| `/professor` | `i0` | `?questao=<id>` |
| `/desempenho` | `c0` | |
| `/conquistas` | `__CQ` | |
| `/radar` | `__RDR` | |
| `/adicionar` | `g0` | |
| `/foco` | `h0` | fora da moldura normal |

## Tradução dos nomes do núcleo

| Nome | O que é |
|---|---|
| `W()` | *hook*: devolve `{ state, service }`. `state` é o acervo inteiro; `service` é o objeto com as operações |
| `re` | componente de link interno: `h(re, { href: "/erros" }, "texto")` |
| `Yr()` | *hook*: parâmetros da rota (`URLSearchParams`). Só pode ser chamado no corpo de um componente, nunca dentro de `useState(() => ...)` ou de um evento |
| `gh()` | *hook*: caminho da rota atual |
| `ka(nome)` | `await ka("db")`: pega uma capacidade do `window.claude`; devolve `null` se não houver |
| `ot(data)` | dia local no formato `AAAA-MM-DD` |
| `Z(texto)` | normaliza texto para comparar (minúsculas, sem acento) |
| `Ae(questao)` | chave única de uma questão (`tec:<número>` nas questões do TEC) |
| `Ee(secao)` | caminho de tema e subtema de uma seção do material |
| `Zb(material)` | monta a árvore disciplina › tema › subtema |
| `zn(n)` | faixa de cor da incidência de um grifo |
| `mo(state)`, `Js(state)` | missões diárias e o progresso de hoje |
| `XO(questoes)` | opções de banca para filtros |
| `Za` | cabeçalho de página (`eyebrow`, `title`, `description`) |
| `da` | janela modal |
| `te` | mensagem de aviso ou erro (`<p class="notice">`) |
| `k`, `Qa`, `V`, `mt`, `st`, `be`, `fe`, `K`, `B`, `S`, `L`, `ee`, `Ct`… | todos são o mesmo `react/jsx-runtime`. `(0, k.jsx)("div", {...})` é o JSX compilado |
| `kt`, `zt`, `Tn`, `qo`, `Vi`, `Ha`, `ph`… | todos são o mesmo `React` (para `useState`, `useMemo`…) |
| `__rdR` | o `React` usado pelos módulos; neles, `let h = __rdR.createElement` |

### Operações do serviço (`service`)

Consulta: `activeMaterial`, `section`, `question`, `performanceQuestions`, `statistics`, `sectionPerformance`, `topicPerformance`, `dueReviews`, `relatedErrors`, `relatedMaterial`, `searchMaterial`, `incidenceContext`, `previewIncidences`, `checkQuestionCode`, `context`.

Questões e análises: `createIntake`, `receiveIntake`, `approveIntake`, `approveIntakeWithMaterial`, `rejectIntake`, `intakeMaterial`, `importResponse`, `addQuestion`, `recordAnswer`, `recordAnalysisSubmissions`, `answerFeedback`, `selectQuestion`, `setCurrentQuestion`, `openQuestionId`, `setQuestionUnderstanding`.

Material: `propose`, `proposeManual`, `prepareProposal`, `proposal`, `reviewProposal`, `classifyMaterial`, `renameSubtopic`, `archiveMaterial`, `restoreMaterial`, `saveMaterialScene`, `saveSimpleSummary`, `saveThemePath`, `placeThemeStep`, `moveThemeStep`, `setThemeStepLevel`.

Grifos: `setHighlightUnderstanding`, `setHighlightNote`, `saveHighlightNoteReview`, `saveHighlightExplanation`, `saveNote`.

Erros: `addError`, `reviewError(id, lembrou, data)`, `setErrorUnderstanding`.

Missões: `saveDailyMission`, `adjustMissionCount`, `completeMission`, `syncDailyCompletions`.

## Dados

### O acervo (`state`)

| Campo | Conteúdo |
|---|---|
| `questions` | questões coladas: `id`, `number` (código no TEC), `subject`, `topic`, `subtopics`, `board`, `year`, `exam`, `statement`, `alternatives`, `correct`, `chosen`, `answeredCorrectly`, `commentary`, `date`, `sectionId`, `source` (`"tec-manual"` nas questões reais) |
| `material` | seções do Material Único: `id`, `subject`, `topicPath`, `topic`, `title`, `text`, `version`, `concepts`, `highlights`, `deletedAt` |
| `material[].highlights` | grifos: `phrase` (trecho literal do texto), `count`, `references` (questões que cobraram: `questionId`, `key`, `board`, `exam`, `evidence`, `explanation`), `understanding` (`understood`, `partial`, `not_understood` ou ausente), `note`, `noteReview` |
| `errors` | caderno de erros: `id`, `questionId`, `questionSnapshot`, `concept`, `correctRule`, `probableCause`, `trap`, `memorizationPhrase`, `reviews` (`{ date, recalled }`) |
| `responses` | análise do Claude por questão (objeto com chave = id da questão) |
| `proposals` | propostas de mudança no material (`status`: `pending`…) |
| `intakes` | fila de questões coladas (`status`: `waiting`, `review`, `rejected`, `approved`) |
| `history` | registro de eventos |
| `dailyMissions`, `missionLog`, `completedMissions` | missões diárias, ajustes manuais (+1/+5) e metas cumpridas |
| `themePaths`, `notes`, `answerHistory`, `currentQuestionId` | trilhas de tema, anotações, histórico de respostas e questão atual |

### Como o acervo é gravado

A classe `sh` divide o acervo em **páginas** na coleção `pages`. Cada documento tem a forma:

```json
{ "collection": "errors", "records": { "[\"<id>\",0]": { "position": 0, "rev": 1793644772667, "value": { } } }, "updatedAt": "...", "writeId": "..." }
```

- O nome do documento é `<coleção>.<sufixo>` (por exemplo `errors.mutcihh32lh2o`). Uma coleção grande ocupa várias páginas, para respeitar o limite de 256 KiB.
- A chave de cada registro é `["id", parte]` em JSON. Um registro grande pode ser partido em várias partes.
- Antes de gravar, a classe escreve um diário em `journal/` e `meta/journal`, e pega uma trava em `meta/lock`, para não corromper o acervo se dois aparelhos salvarem ao mesmo tempo.

### Outras coleções do banco

| Coleção | Documentos | Quem usa |
|---|---|---|
| `fcards` | `srs` (agenda de cada card: `d` próxima data, `i` intervalo, `n` vezes, `r` resultado `u`/`p`/`n`, `t` quando), `q0`…`q7` (perguntas geradas pelo Claude) | Flashcards |
| `rxerr` | `types` (tipo de cada erro: `t`, e o par `a`/`b` quando é confusão), `pairs` (quadros comparativos) | Raio-X |
| `quadro` | um documento por imagem: `sid` (seção), `asset`, `title`, `o` (ordem), `q`/`qn`/`qb` (questão), `read` (leitura do Claude), `fc` (virou flashcard) | Quadro |
| `quadroimg` | imagem em base64, só quando o envio de arquivos não está disponível | Quadro |
| `mapas` | um documento por mapa: `nome`, `disc`, `srs` (`s` degrau, `d` próxima data, `t` último treino, `r` % lembrado), `tr` (treino do mapa inteiro ainda não terminado: `res` com a resposta de cada lacuna já feita, `at`; some ao terminar; `__mpPend` diz se há o que continuar), `pags` (cada página: `id`, `asset` ou `dbimg`, `titulo`, `ramos[].itens[]` com `id`, `x` e as lacunas entre `{{ }}`, `m` selo; `est` dia em que o aluno marcou a página como estudada, AAAA-MM-DD, vazio se não; `rev` dias em que marcou revisão da página, um por dia, em ordem, módulo 40; `apr` com a apresentação escolhida para a página, `{ id, at }`, módulo 46; `mst` com a última resposta de cada lacuna, chave `<id do item>\|<nº>`, valor `y` lembrou/entendido, `p` parcial, `n` não lembrou/não entendido). Cada ramo pode ter `subs` (chaves de nós da árvore do Material, as mesmas de `Zb`) e `sug` (sugestões do Claude ainda não confirmadas). O mapa pode ter `faltas` (`itens[]`: `rid`, `iid`, `sid` seção, `x` afirmação, `txt` parágrafo sugerido, `st` `p` proposta criada ou `x` dispensado). Cada página pode ter `exp` (explicação simples do módulo 38: `sig` retrato dos ramos quando foi escrita, `at`, `bl[]` com `rid` id do ramo, `x` explicação, `e` exemplo) e `nt` (textos pedidos ramo a ramo, módulo 41: id do ramo ou da afirmação › `g` retrato do texto quando a nota foi escrita, `s` explicação simples, `e` exemplo). Cada página pode ter também `ent` (entendimento de cada ramo, módulo 43: id do ramo › `v` marca do aluno `y` entendido / `p` parcial / `n` não entendido, `x` o que ele escreveu, `s` sugestão do Claude, `c` comentário dela, `at`). E `inc` (incidência, módulo 44: `at`, `tot` total de questões escrito na imagem ou 0, `rt` total de questões do relatório em PDF ou 0, `r` id do ramo › `n` questões do ramo ou `p` porcentagem, `c` cor `#rrggbb` ou vazia, `f` fonte `pdf` ou `img`, `b` bancas do ramo `[{ b, n }]`, só pelo relatório; `bt` questões de cada banca no relatório inteiro `[{ b, n }]`, ausente nas páginas calculadas antes da divisão por banca; `i` id da afirmação › vezes que ela cai, pelo relatório). E `pod` (episódio do podcast da página, módulo 45: `sig` retrato dos ramos quando foi escrito, `at`, `t` título, `n` quantas afirmações a página tinha (ausente nos episódios de antes da escrita em partes), `fora` quantas ficaram sem explicação (ausente se nenhuma), `f[]` falas com `q` quem fala, 0 Ana ou 1 Beto, e `x` o texto). A imagem de uma página sem `asset` fica em `quadroimg/<id da página>` | Mapas |
| `tinta` | um documento por página de mapa (mesmo id da página): `mid` (id do mapa), `up`, `tr` (traços feitos à caneta na aba Explicações, módulo 42: `a` âncora, o bloco de texto a que o traço está preso: `h-`, `x-`, `e-` + id do ramo (título, explicação, exemplo) ou `a-`, `s-`, `g-` + id da afirmação (afirmação, explicação, exemplo); traços antigos, da época em que a caneta ficava na aba Ramos, têm `r-<id do ramo>` ou `i-<id da afirmação>`; `w` largura da âncora quando o traço foi feito; `t` `p` caneta, `l` lápis ou `m` marca-texto; `c` índice da cor; `k` cor escolhida fora da lista; `e` espessura em pixels; `o` opacidade do marca-texto e do lápis; `p` só no lápis feito com pressão, um algarismo de 1 a 9 por ponto; `d` pontos a partir do canto da âncora, em meios pixels, cada um como diferença do anterior). Some quando a página fica sem traços ou é excluída | Mapas |
| `lousa` | um documento por ramo com quadro branco (módulo 49), `<id da página>-<id do ramo>`: `mid`, `pid`, `rid`, `t` (nome do ramo quando foi salvo), `up`, `tr` (traços: `t` `p` caneta, `l` lápis, `m` marca-texto ou `f` forma; `f` a forma, `l` linha, `s` seta, `r` retângulo, `o` elipse, com os dois cantos em `d`; `c`, `k`, `e`, `o` e `p` como em `tinta`; `d` pontos do quadro em quartos de pixel, cada um como diferença do anterior). Some quando o quadro fica vazio ou a página é excluída | Mapas |
| `teoria` | um documento por mapa (mesmo id): `nome`, `caps` (`rid` id do ramo, `t` título, `s` retrato do ramo quando o capítulo foi escrito, `auto` subtemas do Material que o Claude achou para o capítulo, `iv` e `gv` (retratos das afirmações do mapa e dos trechos marcados já levados em conta, para detectar o que é novo: `__teNovidades`), `bl` blocos `{ k: "f" fonte | "c" complemento do Claude, x, g: trechos marcados do Material que tratam do mesmo ponto [{ s: id da seção, p: frase }] }`), `livre` (texto mudado pela conversa: os capítulos têm `id` e `rids` em vez de `rid`), `ant` (versão anterior, para desfazer), `chat` (últimas 12 mensagens). Capítulo copiado de outra teoria: `cp` (`<id do mapa de origem>\|<chave>`), `rids` vazio |
| `ciclo` | três documentos. `tec`: `l` (id do assunto › link do caderno no TEC Concursos; módulo 37). `edital`: `nome`, `discs` (`id`, `n` nome, `q` questões, `peso`, `b` blocos por volta, `as` assuntos `{ id, t }`); só existe depois que o aluno edita, antes vale `__ciRef`. `andamento`: `volta`, `done` (blocos feitos na volta, chave `<disciplina>#<nº>`), `cont` (blocos por assunto), `tot` (blocos por disciplina), `log` (últimos 400 blocos), `est` (assuntos marcados como estudados: id do assunto › dia; `__ciEstudado`), `v` (versão do edital para a qual o andamento já foi ajustado). O documento `edital` também guarda `v` |
| `apres` | um documento por página de mapa (mesmo id da página): `mid` (id do mapa), `at`, `sig` (retrato dos ramos quando foi gerada, `__mxSig`), `t` título, `sub` subtítulo, `cenas` (`y` rótulo, `loc` tema, `tom` `alerta` ou `destaque`, `b` quadros: `l` fala com o trecho central entre sublinhados, `s` texto, `cue` etiqueta, `svg` desenho já filtrado, `e` explicação em palavras simples, `ic` peça que a ilustra, `ref` ids das afirmações do mapa em que o quadro se apoia). Some quando o aluno apaga ou a página é excluída | Apresentação |
| `crono` | um documento, `plano` (módulo 47): `cfg` (`ini`, `prova`, `hU` horas em dia útil, `hF` horas no sábado e no domingo, `hR` horas de revisão no domingo, `fim` dias de reta final, `piso` horas mínimas por disciplina, `vistas` disciplinas só de revisão, `folgas`), `pri` (id do assunto › `p` 1 baixa, 2 média, 3 alta e `f` "m" marcado pelo aluno ou "e" estimativa), `prog` (id do assunto › fração já estudada), `dia` (`d` e `it`: o plano de hoje, fixado ao abrir o dia; cada item `a`, `m` minutos, `f` fração do assunto, `ok`), `disc` e `rev` (dias de discursiva e de revisão feitas) |
| `videos` | um documento por vídeo de um assunto do edital: `aid` (id do assunto), `nome`, `fid` (id do arquivo no Google Drive), `rk` (chave de recurso, só em arquivos antigos do Drive), `at`, `up`. O vídeo em si nunca é guardado | Vídeos do assunto |
| `lembrete` | `cfg`: `hs` (horários, até 3), `tz` (fuso), `ap` (aparelho › `sub` inscrição do navegador, `em`). `fila`: `dia`, `it` (próximas perguntas: `m`, `p`, `r`, `t` ramo, `d` matéria, `q` pergunta), preparada pelo app e só lida pelo servidor. `feitos`: `r` (`<página>-<ramo>` › dia) | Lembrete de estudo |
| `pdfs` | um documento por PDF guardado num assunto do edital: `aid` (id do assunto), `nome`, `asset` (o arquivo, em `assets`), `bytes`, `pags`, `tx` (em quantas partes o texto está em `pdftxt`; 0 quando o texto não pôde ser tirado), `at`, `up`, `chat` (últimas 30 mensagens: `r` `u` aluno / `c` Claude, `x`, `pg` páginas citadas, `at`) | PDFs do assunto |
| `pdftxt` | `<id do PDF>t<nº>`: `p` (texto de cada página, na ordem), `de` (índice da primeira página desta parte). Cada parte tem até uns 180 KB | PDFs do assunto |
| `ouvir` | `tempo`: `dias` (`AAAA-MM-DD` › matéria › segundos de leitura em voz alta ouvidos; últimos 120 dias; ao juntar aparelhos vale o maior valor). `gasto`: `meses` (`AAAA-MM` › aparelho › `el` ou `gg:<tipo da voz>` › caracteres pedidos às vozes pagas; últimos 3 meses; cada aparelho só soma na sua parte e ao juntar vale o maior valor; o total do mês é a soma dos aparelhos) | Ouvir |
| `estudo` | um documento por aparelho e mês, `<aparelho>-<AAAA-MM>` (módulo 48): `s` (id da sessão › `k` tópico, `n` nome, `d` matéria, `dia`, `ini` e `f` início e fim em ms, `seg` segundos, `c` 1 se concluída) e `x` (ids das sessões excluídas, deste ou de outro aparelho). Cada aparelho só grava nos seus documentos; o total soma todos | Cronômetro, Desempenho |
| `plano` | `config` (minutos padrão por dia), `w-AAAA-MM-DD` (uma semana, pela segunda-feira): `mins`, `blocks`, `reasons`, `claude` | Plano da semana |

### Preferências no navegador (`localStorage`)

Chaves `magis:*` e `audis:*`: filtros de telas, modo e sessão do dia dos Flashcards (`magis:fc-ses`), cópias locais de `fcards`, `rxerr`, `quadro` e `plano` para abrir rápido, última seção aberta no Material, quadro em que o aluno parou em cada apresentação (`audis:ap-pos`). Nada disso é a fonte da verdade, exceto a sessão de flashcards do dia.

## Sincronização dos dados (pasta `sinc/`)

Fora do claude.ai, o banco de cada aparelho pode ser sincronizado com um repositório **privado** do GitHub, que guarda os mesmos arquivos da pasta `dados/` (`db/<coleção>/<id>.json`, `assets/<id>.<ext>`). Não mexe no núcleo nem nos módulos: fica toda abaixo do `window.claude` simulado.

| Arquivo | Papel |
|---|---|
| `sinc/motor.cjs` | O motor, igual no computador e no celular (vira `site/sinc-motor.js`). Para cada arquivo compara o aparelho, o repositório e a "base" (o sha que o aparelho tinha na última sincronização): recebe, envia ou junta. `juntarPagina` junta páginas do acervo registro a registro (vale o `rev` mais alto, a mesma regra de `dd` no núcleo); `juntar` junta os outros documentos campo a campo, e listas de objetos com `id` item a item |
| `sinc/github.mjs` | Ponte com a API do GitHub (blobs, árvores, commits). Usa `AUDIS_GIT_TOKEN`, `AUDIS_GIT_REPO`, `AUDIS_GIT_RAMO`. Recusa repositório público e caminhos fora de `db/` e `assets/`. `gravar` recebe a versão esperada de cada arquivo e devolve erro `conflito` se o repositório mudou (o motor recomeça) |
| `sinc/pasta.mjs` | Lado do computador: a pasta `dados/` como "local" do motor. O estado fica em `dados/.sinc.json`. "Mudou" é todo arquivo com sha diferente da base, inclusive o que foi mexido fora do app |
| `api/sinc.js` | Função do Vercel: confere `AUDIS_SENHA` e repassa `estado`, `ler` e `gravar` ao GitHub. O token não sai do servidor |
| `pages/sinc-aparelho.js` | Lado do celular: o IndexedDB como "local" e `api/sinc` como "remoto". Estado e marcas de mudança no banco `audis-sinc` (`pages/armazem.js`) |
| `pages/sw.js` e `dev/server.mjs` | Respondem `/__sinc` (estado) e `/__sinc/agora` (uma rodada). O service worker marca cada gravação do app para subir |
| `dev/sinc-pagina.js` | Na página (computador e celular): decide quando pedir uma rodada (ao abrir, 3 s depois de parar de gravar, a cada minuto, ao voltar para o app), mostra o estado no rodapé e aplica o que chegou |
| `scripts/sincronizar-dados.mjs` | `npm run dados:sincronizar`, com `--receber` e `--enviar` para a primeira vez |

Pontos que evitam erro:

- `journal/*` e `meta/*` (diário e trava de gravação do acervo) **não** sincronizam: valem só dentro de um aparelho.
- Quando chegam dados com o app aberto, `window.__audisShim.recarregar` (em `dev/claude-shim.js`) relê as coleções e dispara os `onSnapshot`. O núcleo (`sh.onPages` › `reconcile`) e os módulos que acompanham a coleção se atualizam sozinhos. Se uma coleção foi lida sem `onSnapshot`, aparece o aviso "Chegaram dados de outro aparelho · Atualizar". Módulo novo com armazenamento próprio: use `onSnapshot`, e ponha a chave da cópia do `localStorage` em `CACHES` (`dev/sinc-pagina.js` e `pages/dados.html`).
- Primeira vez num aparelho: se só um lado tem dados, eles vão para o outro. Se os dois têm dados diferentes, o motor para com `escolher` e nada muda até a pessoa escolher. A escolha fica guardada (`inicial`) para a rodada continuar se for interrompida.
- Um documento de mapa ou teoria que cresça além do que o Vercel aceita num pedido (uns 2,5 MB) não sobe; o motor devolve em `grandes`.

## Os módulos

Cada módulo usa um prefixo próprio. Funções com letra minúscula depois de `__` são lógica; com maiúscula, componentes React.

| Arquivo | Prefixo | Conteúdo |
|---|---|---|
| `20-subtemas-auxiliares.js` | `__sb` | codificar a chave de um subtema para a URL e achar o nó na árvore |
| `21-radar-da-banca-e-utilitarios.js` | `__rd` | `__rdR` (React), `__rdLS`/`__rdSS` (localStorage), `__rdHash`, `__rdPath`, `__rdData`; tela `__RDR` |
| `22-entendimento-dos-grifos.js` | `__ut` | barra "Seu entendimento dos grifos" (`__UTB`) |
| `23-conquistas.js` | `__cq` | tela `__CQ`: nível, territórios, flashcards, questões por subtema |
| `24-flashcards.js` | `__fc` | `__fcCards` (monta os cards a partir dos grifos classificados), agenda, geração e correção pelo Claude; `__FCCard`, `__FC` |
| `25-raio-x-dos-erros.js` | `__rx` | classificação dos erros (regras e Claude), pares confundidos, treino (`__RXTrain`), tela `__RX`, abas `__RXW` |
| `26-quadro-do-topico.js` | `__qd` | guarda e lê imagens, leitura pelo Claude, mural e detalhe (`__QD`), alfinete na árvore (`__QDPin`) |
| `27-plano-da-semana.js` | `__pl` | gerador do plano (`__plGen`), progresso automático (`__plProg`), ajuste pelo Claude, tela `__PL`, abas `__PLW`; no fim, `__rxAuto` (abre o treino do Raio-X pela URL) |
| `29-mapa-mental.js` | `__mp` | área Mapas: armazenamento próprio (`__mpStore`, `__mpPut`), leitura de uma página pelo Claude (`__mpReadPage`), lacunas (`__mpParts`, `__mpGaps`, `__mpBuild`), agenda (`__mpSched`), migração do que foi lido no Quadro (`__mpMigrate`); telas `__MP` (lista), `__MPMap` (um mapa), `__MPRamos` e `__MPItemEdit` (correção), `__MPStudy` (treino), `__MPBadge` (contador do menu). Na tela de um mapa ficam à vista só as páginas, Imagem/Ramos/Explicações/Podcast/Apresentação, treinar, ouvir e marcar; Mapa × banca, renomear, mudar a ordem e excluir ficam no painel "Mais". `__MPMap` com `dentro` é o mesmo mapa sem título nem moldura de página, usado na página do assunto (módulo 36), onde abre na Imagem. As imagens usam as funções do Quadro (`__qdPrep`, `__qdStoreImg`, `__qdSrc`) |
| `30-mapas-e-material.js` | `__mp` | ligação dos ramos de um mapa com o Material: índice dos subtemas (`__mpIdx`, `__mpNodesFor`), espelho de questões e grifos (`__mpNodeStats`, `__mpRamoStats`), sugestão de subtemas (`__mpSuggest`) e comparação com o texto das seções (`__mpCompare`) pelo Claude; componentes `__MPSubs` (subtemas de um ramo), `__MPBanca` (Mapa × banca) e `__MPLink` (atalho no Material) |
| `31-teoria.js` | `__te` | área Teoria: um documento por mapa, um capítulo por ramo. Armazenamento próprio (`__teStore`, `__tePut`), escrita pelo Claude com um pedido por ramo, dois de cada vez, gravando cada capítulo assim que chega (`__teGerar`, `__teCap`), capítulos que faltam ou mudaram (`__teFalta`, `__teSigRamo`), e "O que já caiu" lido do Material pelos subtemas do ramo (`__TECaiu`, usa `__mpRamoStats`). Copiar capítulos para a teoria de outro assunto (`__teCopiar`, janela `__TECopia`, aberta na Teoria e no Edital): o texto vai igual, o destino fica `livre` e o mapa do assunto é criado se faltar (`__ciMapaCriar`); como o áudio guardado no aparelho é achado pelo texto (módulo 35), os parágrafos copiados não geram pedido novo à ElevenLabs |
| `32-ciclo-edital.js` | `__ciRef` | edital de referência do Ciclo: Auditor-Fiscal da Receita Federal, Edital nº 1/2026 (FGV, publicado em 18/12/2026), `v` 3. A versão 2 era o conteúdo programático preliminar de 27/11/2026, que substituiu o Edital nº 1/2022. Na versão 3 voltou Economia e Finanças Públicas (`d5`, com os ids de 2022 no que continuou e `d5a29` novo), e cada disciplina ganhou `q` (questões do quadro 9.6.4), `peso` (1 nos Básicos, 2 nos Específicos) e `b` proporcional aos pontos (questões × peso ÷ 6, no mínimo 1). Os ids das disciplinas e dos assuntos não podem mudar: na troca, cada assunto que continuou manteve o id de 2022, mesmo mudando de disciplina. `v` é a versão do edital; `fora` lista os assuntos de 2022 que saíram (`n` disciplina antiga, `p` assunto atual que cobre o mesmo conteúdo). Para trocar de edital de novo: suba `v`, mantenha os ids do que continua, ponha em `fora` o que sai e ajuste `__ciJunta` (módulo 33) se uma disciplina entrar em outra |
| `33-ciclo.js` | `__ci` | área Ciclo: armazenamento próprio (`__ciStore`, `__ciSave`), fila da volta (`__ciFila`), registro e desfazer de bloco (`__ciFeito`, `__ciDesfazer`), cronômetro de 25 min guardado no localStorage (`audis:ci-timer`), mapa do edital por disciplina (`__CIDisc`). Troca de edital sem gravar nada ao abrir: `__ciEd` devolve o edital salvo já atualizado para a versão de `__ciRef` (`__ciMigEd`: mantém os blocos por volta e o que o aluno criou; vindo da versão 2, a disciplina com os blocos do padrão antigo, `__ciPadV2`, passa aos blocos novos) e `__ciAn` devolve o andamento com os blocos das disciplinas que entraram em outra somados (`__ciMigAn`, `__ciJunta`). Não usa IA |
| `34-edital.js` | `__ed` | área Edital: índice das disciplinas, um painel por disciplina e um quadro por assunto. Cor do quadro: forte se o assunto está marcado como estudado (`est` no andamento do Ciclo), clara se tem teoria ou mapa, tracejada se não tem nada (`__edInfo`). O quadro é um link para `/assunto?a=<id>`. Aviso dos assuntos que saíram do edital e em que o aluno tem marca de estudado, blocos, mapa ou teoria (`__edFora`, `__EDFora`), com atalho para o material e para o assunto atual. Não guarda nada: lê `__ciEd`, `__ciAn`, `__mpStore` e `__teStore`. Não usa IA |
| `36-assunto.js` | `__as` | página de um assunto do edital (`__AS`). O mapa mental é o centro: aparece aberto (`__MPMap` com `dentro`), ou, se o assunto não tem mapa, um convite para criar (`__ciMapaCriar`). Ao lado (abaixo do mapa até 1180 px, com uma fileira de atalhos no topo que leva a cada cartão): teoria (abrir, criar com `__ciAbrir`, ouvir, copiar com `__TECopia`), TEC, PDFs, subtemas do Material (ramos do mapa e `auto` dos capítulos, com `__mpRamoStats`), Ciclo e áudio da matéria (`__OVTempo`). A marca de estudado (`__ciEstudado`) é o botão ao lado do título. Não guarda nada próprio e não usa IA |
| `35-ouvir.js` | `__ov` | leitura em voz alta com a voz do aparelho (`speechSynthesis` do navegador; não usa IA nem o banco). Fila de frases curtas (`__ovFrases`, com as abreviações jurídicas abertas por `__ovFalado`), tocar, pausar, pular parágrafo, velocidade, hora de parar (`__ovTocar`, `__ovPausar`, `__ovPular`, `__ovVel`, `__ovSono`); botão `__OVBtn` e barra `__OVPlayer`. Onde o servidor tem a chave da ElevenLabs ou do Google (`/__config` devolve `vozes: [{ id: "el" | "gg" | "gg2"…, nome, chave, tipo, gratis }]`, uma por voz de `GOOGLE_TTS_VOICE`), pede o áudio de cada parágrafo em `/__voz` com `{ text, fonte }` (`__ovBusca`, `__ovFalarEl`; `__ovS.el` guarda a fonte em uso, ou `""` para a voz do aparelho) e toca num `<audio>`. Havendo voz paga (`__ovSoPagas`), a voz do aparelho não é oferecida nem usada: se a voz paga falhar, `__ovSemEl` para a leitura no mesmo parágrafo com a mensagem, e tocar de novo tenta a mesma voz; `__ovAbrir` espera a resposta de `/__config` antes de começar, para não abrir com a voz do aparelho. O áudio guardado no aparelho tem a `chave` da voz no endereço, então trocar de voz não toca áudio da outra. Caracteres pedidos por mês: `__ovGSoma` (grava em `ouvir/gasto`), `__ovGMes`, linha do leitor `__ovGLinha` (com a cota grátis do Google). A ponte fica em `ia/voz.mjs` (usada por `dev/server.mjs` e `api/voz.js`; no site publicado, `pages/sw.js` encaminha com a senha); a cota de cada tipo de voz do Google está em `tipoGoogle`. A Teoria monta os parágrafos com `__ovDaTeoria`; os ids `te-h-<capítulo>` e `te-b-<capítulo>-<nº>` dos elementos servem para destacar o trecho lido. Os mapas usam `__ovDoMapa` (nome de cada ramo e suas afirmações, página por página; ids `mp-r-<ramo>` e `mp-i-<afirmação>`): `__MPMap` mostra a página que está sendo lida e pausa a leitura ao abrir o treino. Tela bloqueada: enquanto a leitura toca, `__ovVivo` repete um áudio de silêncio num segundo `<audio>` para o celular não congelar a página entre um trecho e outro, e `__ovSessao` mostra a leitura na tela de bloqueio com tocar, pausar e pular parágrafo (Media Session). Preferências em `audis:ov` no localStorage (`aj`: painel "Voz e gasto" aberto). Tempo ouvido por dia e por matéria: `__ovTick` soma o tempo de relógio com a leitura tocando (a cada 5 s e a cada mudança do leitor), `__ovTGrava` grava em `ouvir/tempo` a cada minuto e ao pausar, `__ovTSeg` consulta; quadro `__OVTempo` (tela Teoria e página do assunto) e gráfico por dia `__OVGraf` (tela Hoje; período em `audis:ov-graf`) |
| `37-tec-concursos.js` | `__tc` | caderno do TEC Concursos de cada assunto do edital: o aluno cola o link (ou o texto de compartilhar do TEC, de onde `__tcLimpa` tira o endereço), guardado em `ciclo/tec` pelo `__ciSave` do módulo 33. Cartão `__TCCartao` na página do assunto (abrir, trocar, tirar) e etiqueta `__TCEtiqueta` ("TEC ↗") no quadro do Edital, fora do link do quadro. No Android, `__tcLink` troca o link do TEC por um `intent://` com `S.browser_fallback_url`, para o sistema abrir o app do TEC; `__tcPacote` (`com.tecconcursos`) manda o pedido direto ao app do TEC. Como não se sabe se o app aceita abrir o link de um caderno, o cartão também tem "Só abrir o app" (`__tcApp`, abre a tela inicial do app). Não usa IA |
| `38-explicacao-do-mapa.js` | `__mx` | explicação simples de todos os ramos de uma página de mapa de uma vez: o Claude escreve, para cada ramo, uma explicação em linguagem fácil e um exemplo (`__mxGerar`, `__mxPrompt`, `__mxNorm`), guardados em `exp` na página do mapa (`__mpUpdPage`). `__mxSig` é o retrato dos ramos, para avisar quando a página mudou depois. Só lógica: a tela é a aba Explicações do módulo 41 |
| `39-pdf-do-assunto.js` | `__pf` | PDFs de um assunto do edital (por exemplo, o caderno do TEC impresso em PDF). Cartão `__PFCartao` na página do assunto (lista e "Adicionar PDF") e tela `__PF` (`/pdf`): leitor `__PFLeitor` e conversa `__PFConversa`, lado a lado acima de 1100 px e em abas (Ler, Conversar) abaixo disso. O arquivo vai para `assets` (`__pfAdicionar`); no envio, o pdf.js tira o texto de cada página e grava em `pdftxt` (`__pfTextoDe`, `__pfLinhas`: segue a ordem do arquivo, que nos PDFs do Word é a de leitura, célula por célula das tabelas; itens na mesma altura viram uma linha; marcadores soltos como "12)" e "a)" voltam para o começo da linha deles). Feito para dois tipos de PDF: o caderno do TEC impresso e o relatório de estudo (tabelas por banca e sub-tema, "Nº N no caderno", código Q…). O leitor desenha cada página num `<canvas>` na resolução da tela (`devicePixelRatio`, até 3; área limitada a 14 milhões de pixels) só quando ela chega perto da área visível, e apaga as que se afastam (`__PFPag`); zoom de 50% a 400% (botões, pinça no celular e Ctrl + roda/pinça do trackpad no computador: durante o gesto as folhas só são esticadas com `transform`; ao soltar, o zoom muda e as páginas são redesenhadas nítidas) e "ir para a página". No computador, "Esconder a conversa" deixa o PDF na largura toda (preferência em `audis:pf-so` no localStorage). O pdf.js fica em `vendor/pdfjs/` (fora do `app.js`, com extensão `.js` para todo servidor mandar o tipo JavaScript que módulos e workers exigem) e é carregado na hora (`__pfLib`). Se o leitor não abre, a tela diz por quê (`sem_arquivo`: o arquivo não está neste aparelho, por exemplo porque foi guardado em outro e era grande demais para sincronizar; `rede`; `pdf`: o pdf.js falhou, com o detalhe do erro) e oferece "Tentar de novo", "Abrir no leitor do aparelho" e "Escolher o arquivo de novo" (`__pfTrocarArquivo`: liga um arquivo novo ao mesmo PDF, mantendo a conversa e o texto); onde ele não existe (claude.ai), o PDF abre no leitor do navegador e a conversa fica escondida. Conversa: `__pfPerguntar` manda ao Claude o texto do PDF inteiro (até 400 mil caracteres, uns 110 mil tokens; acima disso, as páginas citadas na pergunta e as que têm mais palavras dela, `__pfEscolher`), as últimas 12 mensagens e a pergunta, com `cache: true` (o servidor liga o cache automático da API, então as perguntas seguintes pagam uma fração do texto). Resposta em JSON (`resposta`, `paginas`); "(pág. N)" no texto vira link para a página no leitor (`__pfTexto`). Atalhos prontos de pergunta em `__pfAtalhos` |
| `40-mapa-estudado.js` | `__me` | Página do mapa estudada e revisada. Na tela do mapa, `__MEMarcar` (logo abaixo dos botões da página aberta) tem "Marcar página como estudada" e "Marcar revisão de hoje": a revisão vale para o dia (marcar de novo no mesmo dia desfaz) e também marca a página como estudada; tirar a marca de estudada apaga as revisões da página, com confirmação. Grava `est` e `rev` na página (`__meMudaPag`, que também tira os campos `est` e `rev` do mapa inteiro, da primeira versão, que não contam mais). As abas das páginas ganham um ponto (`__MEAba`) e o cabeçalho do mapa, uma barra fina com "N de M páginas estudadas · K revisadas" (`__MEResumo`). Gráficos, sempre contando páginas: `__MEGrafico` (números, barra alta dividida em revisada › estudada sem revisão › não estudada, linhas finas por disciplina e "Ver em tabela") e `__MESemanas` (colunas das últimas 8 semanas: páginas marcadas como estudadas e revisões). Aparece na tela Mapas (`__MEMapas`, por disciplina do mapa) e no Edital ("Mapas do edital": páginas dos mapas ligados aos assuntos, com quantos assuntos ainda não têm mapa com páginas; as linhas por disciplina ficam em "Ver por disciplina"). No Edital, o cabeçalho de cada disciplina conta as páginas estudadas e revisadas e cada quadro mostra "mapa: N de M páginas estudadas · K revisadas" |
| `41-ramo-a-ramo.js` | `__rr` | Ramo a ramo. A página de um mapa mostra uma coisa de cada vez, em qualquer largura: Imagem, Ramos ou Explicações (`side` em `__MPMap`). Na aba Ramos, tocar no nome de um ramo ou numa afirmação abre as opções (`__RRAcoes`; `__rrToque` faz do elemento um botão): explicar mais simples, dar um exemplo (`__rrGerar`, `__rrPrompt`; um pedido por toque, e pedir de novo manda o texto anterior para vir outro) e ouvir (`__rrOuvir`, com o leitor do módulo 35). Os textos ficam em `nt` na página do mapa, com o retrato do texto (`__rrSig`): se o ramo ou a afirmação mudar, a nota deixa de valer e sai na próxima gravação. `__rrNota` devolve o que vale para um ramo (a nota dele ou, na falta, a explicação da página, `exp`) ou para uma afirmação. A aba Explicações (`__RRPag`) mostra os ramos e as afirmações com todos os textos, "Ouvir as explicações" (`__rrParsPag`; ids `mx-h-`, `mx-x-`, `mx-e-` + id do ramo e `mx-i-`, `mx-s-`, `mx-g-` + id da afirmação; quando o leitor está num id `mx-`, `__MPMap` abre essa aba), "Explicar todos os ramos" (`__mxGerar`) e "Apagar" (tira `exp` e `nt`). Sem `sample`, os botões de pedir somem; ouvir e os textos guardados continuam |
| `42-caneta.js` | `__cn` | Caneta na aba Explicações (ali nada abre nem fecha, então o texto só muda de lugar quando entra uma explicação nova). `__CN` (dentro de `__RRPag`, módulo 41) põe o botão "Anotar com a caneta" e um SVG por cima do texto. Com a anotação ligada (ela e a ferramenta em uso continuam nas outras páginas enquanto o app está aberto: `__cnS.on`, `__cnS.fer`), o SVG recebe os toques: caneta, lápis (com caneta que sente pressão, `pointerType` `pen`, cada ponto guarda a força e o traço é pintado por dentro com espessura variável: `__cnLarg`, `__cnFita`; com dedo ou mouse, ou com "Sentir a pressão" desligado, é um traço uniforme), rabisco (não é guardado nem ancorado: o traço entra direto no SVG e some sozinho depois dos segundos escolhidos, de 2 a 30), marca-texto (desenhado num segundo SVG, `cn-fundo`, atrás do texto: `.rr-pag` isola a pilha e o fundo dos exemplos fica translúcido para deixar ver; com "Alinhar ao texto", o traço quase reto vira linha reta e `__cnGrifo` o encaixa no meio da linha de texto mais perto, do começo da primeira à ponta da última palavra coberta em pelo menos 35%) e borracha (apaga o traço inteiro; o botão de borracha da caneta também apaga), seis cores de cada e uma cor livre, "Ajustes" (espessura da caneta e do marca-texto, opacidade do marca-texto, alinhar ou não ao texto, tamanho da borracha, amostra e "Voltar ao padrão"; limites em `__cnLim`, padrão em `__cnPad`, guardados por aparelho em `audis:cn-ajustes` no `localStorage`; cada traço leva a espessura, a opacidade e a cor com que foi feito), Desfazer (até 40 passos, só enquanto a página está aberta) e Apagar tudo. Desligada, os traços continuam à vista e os toques voltam para a página. Cada traço fica preso ao bloco de texto mais perto (`__cnAncora`): título do ramo, explicação ou exemplo do ramo, afirmação, explicação ou exemplo da afirmação (`__cnMede` lê os ids `mx-` do módulo 41), com posição relativa a esse bloco: quando entra uma explicação ou um exemplo antes dele, ou a largura muda, `medir` (a cada renderização e por `ResizeObserver`) recalcula e o traço acompanha, na proporção da largura; se o texto quebrar em outras linhas, ou a explicação for escrita de novo, o traço deixa de coincidir com as palavras. Traço de bloco que não existe mais sai na próxima gravação (`__cnVivos`). Os traços antigos (`r-`, `i-`) são desenhados no título do ramo e na afirmação. Dedo e caneta: até aparecer uma caneta (`pointerType` `pen`), o dedo desenha (`touch-action: none`); depois, o dedo rola a página e só a caneta escreve (o `touchstart` ouvido fora do React impede a rolagem só no toque da caneta), e um botão troca isso (`audis:cn-dedo` no `localStorage`, por aparelho). Armazenamento próprio (`__cnS`, `__cnPut`, coleção `tinta` com `onSnapshot`), pontos enxutos por `__cnSimp` e `__cnCod`; o documento não passa de `__cnMax` (235 mil caracteres). `__mpDropImg` chama `__cnDrop` ao excluir a página ou o mapa. Não usa IA |
| `43-entendimento-do-ramo.js` | `__er` | Entendimento do ramo. Nas opções de um ramo (aba Ramos, dentro de `__RRAcoes`), o bloco `__EREntendi` tem uma caixa de texto para o aluno escrever o que entendeu, "Avaliar o que escrevi" (`__erAvaliar`, `__erPrompt`: o Claude compara com as afirmações do ramo e sugere uma das três marcas, com um comentário) e os três botões Entendido, Parcialmente entendido e Não entendido. A sugestão só destaca um botão; a marca é a que o aluno toca (tocar de novo desmarca). Grava em `ent` na página do mapa (`__erMuda`, que tira os ramos que não existem mais). `__EREtiqueta` mostra a marca ao lado do nome do ramo. Sem `sample`, some só o botão de avaliar |
| `44-incidencia-do-ramo.js` | `__in` | Incidência do ramo e de cada afirmação (não usa as questões do acervo). "Calcular incidência" na aba Ramos (`__INBotao`, em `__MPRamos`) preenche a página (`__inCalcular`), com dois pedidos ao mesmo tempo. Primeiro vale o relatório em PDF do assunto do edital a que o mapa pertence (`map.ci`; `__inPdfs` pega os PDFs do módulo 39 que têm texto, com o relatório na frente; `__inDoPdf`, `__inPromptPdf`): número de questões de cada ramo, vezes que cada afirmação cai ("Nx") e total do relatório. Depois a imagem da página (`__inDaImagem`, `__inPromptImg`): número dos ramos que o relatório não trouxe, total escrito na imagem e a cor de cada ramo. Sem PDF vale só a imagem; uma leitura pode falhar sem derrubar a outra. Nada é estimado. `__INEtiqueta` mostra ao lado do nome do ramo "N de TOTAL questões · P%" na cor lida da imagem (`__inDe`: o total é o da mesma fonte do número; sem total, a soma dos ramos dessa fonte na página) `__INBancas` embaixo do nome as bancas que cobraram o ramo ("FGV 12 de 30 · 40%", sobre o total da banca no relatório) e `__INItem` um "Nx" discreto no fim da afirmação. A divisão de um ramo é descartada se a soma das bancas passa do número dele. Se o relatório falha numa página que já tinha os números dele, nada é trocado. Grava em `inc` na página. Na tela Mapas, o quadro `__INTodos` calcula todas as páginas de todos os mapas, uma de cada vez (`__inTodos`: só as que faltam, só as sem divisão por banca, `__inSemBanca`, ou todas de novo, com Parar; para depois de três falhas seguidas). Serve para calcular no computador, onde estão os PDFs: o resultado sincroniza com os outros aparelhos mesmo quando o PDF não vai |
| `45-podcast-do-mapa.js` | `__pc` | Podcast do mapa. A aba Podcast de uma página (`__PCPag`, ao lado de Explicações; `side` `pod` em `__MPMap`) guarda um episódio por página: o Claude escreve o roteiro de uma conversa entre dois apresentadores, Ana (explica) e Beto (pergunta como aluno), a partir dos ramos e das afirmações (`__pcGerar`, `__pcPrompt`, `__pcNorm`). A página é escrita em partes de até `__pcParte` afirmações, um pedido por parte, e um pedido final faz a recapitulação; cada fala diz quais afirmações explica (`cobre`) e as que faltaram são pedidas de novo até duas vezes (`__pcEscreveParte`). Episódio antigo de página com mais de 15 afirmações é avisado e pode ser escrito completo (`__pcCurto`). "Gerar podcast" escreve o episódio de todas as páginas lidas que ainda não têm, uma de cada vez, começando pela aberta (`__pcTodas`, com "Parar depois deste episódio"; para no primeiro erro); há também "Gerar só desta página", "Escrever este episódio de novo" e "Apagar". Grava em `pod` na página do mapa; `sig` é o `__mxSig` da página, para avisar quando ela mudou depois. Ouvir usa o leitor do módulo 35 (`__pcPars`: o título e as falas, ids `pc-t-<página>` e `pc-f-<página>-<nº>`; quando o leitor está num id `pc-`, `__MPMap` abre essa aba): "Ouvir o episódio" ou "Ouvir a partir deste" (segue pelos episódios das páginas seguintes). O título e as falas de Ana levam `v: 0` (voz feminina) e as de Beto `v: 1` (masculina). A voz escolhida no leitor fica com quem combina com ela. Para o outro, na voz paga (`__ovFonteDe`), entra uma do gênero certo da mesma conta de gasto ou, se não houver, de outro tipo do Google com cota grátis sobrando; o gênero vem em `sexo` de `/__config` (`sexoGoogle`, em `ia/voz.mjs`). Na voz do aparelho (`__ovVozAp`), o gênero é deduzido do nome, e sem voz masculina Beto fica com a mesma em tom mais grave. Sem `sample`, os botões de gerar somem; ouvir e os roteiros guardados continuam |
| `46-apresentacao.js` | `__ap` | Apresentação do mapa. A aba Apresentação de uma página (`__APPag`, ao lado de Podcast; `side` `apr` em `__MPMap`, e aparece mesmo com a página ainda não lida) mostra um filme curto e interativo dentro do app, num `iframe` com `srcDoc` e `sandbox="allow-scripts"` (`__APQuadro`, com "Tela cheia": a do navegador e, onde ela não existe, uma moldura que cobre a página): o filme não alcança o banco nem a página do app. Dois tipos. **Prontas**: páginas HTML inteiras em `src/apresentacoes/<id>.html`; `scripts/build.mjs` (`apresentacoesJs`) põe cada uma no `app.js` com `__apPronta({ id, t, disc, min, html })`, lendo o título do `<title>` e a disciplina e os minutos de `<meta name="audis:disc">` e `<meta name="audis:min">`; a página do mapa guarda só `apr { id, at }` ("Usar nesta página"). **Geradas**: "Gerar apresentação" (`__apGerar`, `__apPrompt`, um pedido por página, a partir dos ramos, das marcas e da incidência) pede ao Claude só o conteúdo em JSON: cenas com rótulo, tema e tom, e quadros com fala, texto, a mesma ideia em palavras simples (`e`) com a peça que a ilustra (`ic`), etiqueta, um desenho em SVG e as afirmações do mapa em que o quadro se apoia (`ref`). A incidência de cada quadro não é guardada: `__apInc` calcula ao abrir, a partir de `ref` e do `inc` da página (vezes que a afirmação cai, questões do ramo ou a marca "cai muito"; o nível compara com a média da página), e o filme mostra no canto de cima. O motor amplia cada desenho até ocupar o quadro e, em pé, dá ao desenho a altura que sobra acima do texto mais alto; texto e desenho lado a lado só a partir de 1100 px de largura. `__apNorm` valida e corta os tamanhos; `__apSvg` refaz cada desenho só com os elementos, atributos e classes que o motor conhece e as peças prontas (`__apPecas`), e joga fora o resto (script, estilo, imagem, link, evento). O visual vem do motor, `src/apresentacoes/_motor.html`, que o build põe em `__apMotor`; `__apHtml` troca `/*DADOS*/null` pelo conteúdo. O motor tem uma política de conteúdo que só deixa buscar as letras. O pedido exige desenho em todo quadro; nos filmes antigos, quadro sem desenho mantém o anterior da cena; cena que começa sem desenho mostra o rótulo em letras grandes. As classes de estilo e as peças do `<defs>` do motor estão descritas no pedido: mudou num, mude no outro. Guarda na coleção `apres` (armazenamento próprio, `__apS`, com `onSnapshot`); "Gerar de novo" e "Apagar"; excluir a página do mapa apaga junto (`__apDrop`, chamado em `__mpDropImg`). A gerada vale mais que a pronta quando a página tem as duas. **Onde parou**: a cada quadro o filme avisa a página do app (`postMessage` com `{ audisAp: 1, s, b }`, cena e quadro), `__APQuadro` confere que a mensagem veio do próprio `iframe` e guarda por página do mapa em `audis:ap-pos` no `localStorage` (`__apPosGuarda`; por aparelho, com a versão do filme: `at` da gerada ou id da pronta). Ao abrir, `__apPos` devolve a posição e ela entra no lugar de `/*INI*/null` do filme, que pula a capa e abre naquele quadro; parado no último quadro, ou filme gerado de novo, volta para a capa. "Ver do início" apaga a posição |
| `47-cronograma.js` | `__cr` | Cronograma (`__CR`). Fila que se ajusta: `__crPlano` refaz o plano a cada abertura, de hoje até o fim da matéria nova, com os assuntos ainda não marcados como estudados (`est` no andamento do Ciclo). Tempo da disciplina por questões × peso com piso de horas; dentro dela, ordem e tempo pelo que mais cai (`__crPrioridades`: marca do aluno, total de questões do relatório do assunto em `inc.rt` quando a disciplina tem três ou mais, estimativa do Claude em `__crEstimar`, senão média; tempo 4:2:1). `__crDia` dá a fase e os minutos do dia (dia útil, sábado, domingo com revisão, discursiva quinzenal, folga, reta final). O plano de hoje é guardado (`__crFixarHoje`) para não mudar enquanto o aluno marca os itens (`__crMarcar`, que fecha o assunto no Ciclo quando o último pedaço é feito). O plano dos dias que passaram fica em `ant` (`__crVirar`, que também recalcula os dias em que o app não foi aberto); o que não foi marcado neles acumula em hoje (`__crPend`) até ser marcado ou voltar para a fila (`__crSoltar`). "Já estudado" (`__crHist`) lista por dia tudo o que tem `est` e os pedaços feitos. Teste: `npm run test:cronograma`. Ícone `__crIcon` e item de menu no núcleo. |
| `48-tempo-de-estudo.js` | `__tp` | cronômetro de estudo: cronômetro guardado no aparelho e dividido entre abas (`__tpTimer`, `__tpTick`), tópico da tela (`__tpTopico`; Flashcards e Raio-X avisam o tópico com `__tpUseFoco`), troca de tópico (`__tpTela`), gravação (`__tpGrava`) e soma das sessões (`__tpSessoes`); barra `__TPBarra`, na moldura do app (`rO`), que define `--tp-b` (onde ela termina) para o que também se prende no topo; quadro `__TPTempo`, na tela Desempenho |
| `49-quadro-branco.js` | `__qb` | Quadro branco de cada ramo. `__QBBotao` (em `__RRPag`, módulo 41) abre `__QB`, um `<dialog>` em tela cheia (`showModal`, porque `.rr-pag` isola a pilha). Usa da Caneta (módulo 42) o desenho dos traços, as cores, os limites e o ajuste do dedo (`audis:cn-dedo`); os ajustes das ferramentas ficam em `audis:qb-ajustes`. `__QBTexto` mostra o conteúdo do ramo junto do quadro (escolha de esconder em `audis:qb-texto`). Os traços ficam em pontos do quadro e a vista (`x`, `y`, `z`) é só da tela. `down`, `move` e `fim` separam caneta, dedo (um dedo desenha ou move; dois sempre movem e aproximam) e mouse (a roda move, Ctrl + roda aproxima); toque durante o traço da caneta é ignorado. `__qbUse` acompanha só os quadros da página aberta, e não dá para escrever antes de eles carregarem. Gravação que falha fica em `__qbS.pend` e é repetida a cada 8 s. `__qbSoltos` lista os quadros de ramos que saíram da página; `__mpDropImg` chama `__qbDrop`. Não usa IA |
| `50-videos-do-assunto.js` | `__vd` | Vídeos de um assunto do edital. Cartão `__VDCartao` na página do assunto e player `__VD`, um `<dialog>` em tela cheia com o `/preview` do Google Drive num iframe. `__vdLer` tira o id do arquivo do link e recusa pastas e outros sites. A privacidade é a do arquivo no Drive. Não usa IA |
| `51-lembrete.js` | `__lb` | Lembrete e estudo de 5 minutos. Cartão `__LBCartao` no Cronograma (inscrição em `__lbLigar`, só quando `/__config` traz `push`) e tela `__LBRapido`. `__lbMonta` ordena os ramos (assuntos de hoje, atrasados, próximos dias e já estudados; os menos vistos antes) e `__lbFila` grava as perguntas. O servidor é `lembrete/servidor.mjs`, chamado por `api/lembrete.js`; o aviso é mostrado em `pages/sw.js` (`push` e `notificationclick`). A chave VAPID sai do `AUDIS_GIT_TOKEN` por HKDF |
| `28-material-unico-do-subtema.js` | `__SBV` | leitura de um subtema inteiro; é o único módulo escrito no estilo do compilador |

Pontos em que o núcleo foi alterado para encaixar os módulos (procure pelo nome):

- Rotas em `wM` (`90-nucleo-2.js`): `__PLW`, `__RXW`, `__RDR`, `__FC`, `__CQ`, `__MP`, `__ED`, `__CR`, `__AS`, `__PF`.
- Tela Hoje (`ZC`): gráfico `__OVGraf`, logo depois dos números do dia.
- Moldura (`10-nucleo-1.js`): em `/assunto` e `/pdf`, o item Edital do menu fica ativo e o topo mostra "Edital".
- Menu lateral (`10-nucleo-1.js`): itens Flashcards, Mapas, Conquistas e Radar, com os ícones `__fcIcon`, `__mpIcon`, `__cqIcon`, `__rdIcon`, e os contadores `__fcBadge` e `__MPBadge`.
- Tela Material (`t0`) e Material único do subtema (`__SBV`): atalho para o mapa (`__MPLink`).
- Tela Material (`t0`): aba "Quadro" (`__QDTab`, `__QD`), barra `__UTB`, botão "Material único do subtema" (`__sbOpen`, `__SBV`).
- Árvore do material (`DO`): alfinete `__QDPin`.
- Flashcards (`__fcCards`, `__FCCard`): cards vindos do Quadro (`__qdFcAdd`, `__QDFcBack`).

## Chamadas ao Claude

Todas usam `sample(...)` ou `sample.json(...)`, com `modelTier` `quick`, `default` ou `complex`. A opção `cache: true` (só fora do claude.ai; lá é ignorada) liga o cache automático da API em `ia/claude.mjs`: serve para pedidos que repetem um texto longo, como a conversa sobre um PDF.

| Onde | Função | Nível |
|---|---|---|
| Analisar questão colada (com ferramentas `buscar_material`, `ler_secao`, `conferir_codigo`, `enviar_analise`) | `kO` | escolhido na tela |
| Trilha de um tema | `AO` | `default`, com nova tentativa em `complex` se a resposta vier cortada |
| Cena visual do material, explicação de um grifo, análise de anotação, resumo simples | `RO`, `jO`, `qO` e a função de resumo em `90-nucleo-2.js` | `default` ou `complex` |
| Radar: agrupar pegadinhas | `__rdGroup` | `default` |
| Flashcards: gerar perguntas / corrigir resposta | `__fcGen` / `__fcGrade` | `default` / `quick` |
| Raio-X: classificar erros / quadro comparativo | `__rxClassify` / `__rxCompare` | `quick` / `default` |
| Quadro: ler imagem e comparar com o material | `__qdRead` | `default`, com imagem |
| Mapas: sugerir subtemas para os ramos / comparar o mapa com o Material | `__mpSuggest` / `__mpCompare` | `default` |
| Mapas: transcrever a página em ramos e lacunas | `__mpReadPage` | `default`, com imagem |
| Mapas: conferir a resposta escrita numa lacuna e sugerir entendido, parcial ou não entendido | `__mpGrade` | `quick` (resposta igual ao trecho não gera pedido) |
| Mapas: explicação simples de cada ramo da página, com exemplo | `__mxGerar` | `default` |
| Mapas: explicação simples ou exemplo de um ramo ou de uma afirmação | `__rrGerar` | `default` |
| Mapas: roteiro do episódio de podcast de uma página (um pedido por página) | `__pcGerar` | `default` |
| Mapas: cenas, falas e desenhos da apresentação de uma página (um pedido por página) | `__apGerar` | `default` |
| Mapas: incidência de cada ramo e afirmação pelo relatório em PDF do assunto (com cache da API) / pela imagem da página | `__inDoPdf` / `__inDaImagem` | `default` / `default`, com imagem |
| Cronograma: estimar o que mais cai em cada disciplina (um pedido por disciplina) | `__crEstimar` | `default` |
| Mapas: ler o que o aluno escreveu sobre um ramo e sugerir entendido, parcial ou não entendido | `__erAvaliar` | `default` |
| Teoria: achar no Material os subtemas de cada ramo / escrever um capítulo | `__teLigar` / `__teCap` | `default` |
| Teoria: acréscimo num capítulo já escrito (afirmações e trechos marcados novos) | `__teInc`, chamado por `__teAtualizarPag` e por `__teGerar` | `default` |
| Teoria: conversa para mudar o texto (plano da mudança / um pedido por capítulo reescrito) | `__teConversa` / `__teCapChat` | `default` |
| Plano: ajustar por pedido em texto | `adjust` dentro de `__PL` | `default` |
| PDFs do assunto: conversa sobre o PDF (com cache da API) | `__pfPerguntar` | `default` |

Os prompts tratam o texto do aluno e das questões como dado, pedem JSON e validam a resposta antes de salvar.

## Cores usadas nos gráficos

- Entendimento dos grifos: verde `#3d8b57`, âmbar `#c99a2e`, vermelho `#c4473a`, cinza hachurado para "sem marcação".
- Consolidação dos flashcards (azuis): `#2b5c8a`, `#6f9fcf`, `#b3cde8`.
- Questões: certas em violeta `#6250d6`, erradas em laranja `#eb6834`.
- Blocos do plano: questões verde `#516a43`, erros laranja `#eb6834`, flashcards azul `#2b5c8a`, material âmbar `#c99a2e`, fechamento violeta `#6250d6`.
- Páginas de mapa estudadas e revisadas (um tom só, do mais feito ao menos feito): revisada `#006a73`, estudada sem revisão `#14a3a8`, não estudada `#8fd6d0`; disciplina sem páginas no cinza das linhas `#e5e8e4`.
