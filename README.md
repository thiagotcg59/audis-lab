# Audis Lab

App de estudos para concursos, exportado do artefato do claude.ai (versão 29, de 08/11/2026), com um ambiente local para continuar o desenvolvimento fora do Claude.

## Leia antes: isto não é o projeto TSX original

O artefato do claude.ai guarda só o app **compilado**: um `app.js`, um `app.css` e um `index.html`. O projeto original em TSX não está no artefato e não esteve nas conversas em que o Audis Lab foi evoluído. Todas as funções novas foram escritas direto sobre o código compilado.

O que há neste projeto:

| Parte | O que é | Estado do código |
|---|---|---|
| `src/modulos/` | As funções acrescentadas depois: Radar da banca, entendimento dos grifos, Conquistas, Flashcards, Raio-X dos erros, Quadro do tópico, Plano da semana, Material único do subtema | **Código-fonte de verdade**: foi escrito à mão em JavaScript, com nomes legíveis e `React.createElement` (sem JSX). Só foi reformatado. |
| `src/10-nucleo-1.js` e `src/90-nucleo-2.js` | O núcleo do app: dados, telas principais (Hoje, Missões, Material, Erros, Professor, Desempenho, Adicionar), análise de questões | **Saída do compilador**, reformatada. A lógica está toda lá, mas os nomes de variáveis e funções são curtos (`W`, `re`, `ot`, `Z`…) e o JSX aparece como chamadas `jsx(...)`. |
| `src/00-vendor.js` | React e ReactDOM empacotados | Biblioteca de terceiros. Não é para editar. |
| `src/app.css` | Todo o estilo | Reformatado; classes com nomes legíveis. |

Se o projeto TSX original ainda existir, ele está onde o Audis foi criado pela primeira vez (outro computador, outra conversa ou repositório). O código compilado tem vestígios de uma versão com servidor próprio e login (`/login`, "conector Audis (MCP)"), o que indica que o original era um app web com servidor. Vale procurar por uma pasta com `package.json` e arquivos `.tsx`. Se você achar, as funções de `src/modulos/` podem ser portadas para lá.

## Como rodar

Precisa de Node 20 ou mais novo.

```bash
npm run dev
```

Abra http://127.0.0.1:5173. O app sobe com os seus dados (pasta `dados/`). Depois de editar qualquer arquivo de `src/`, basta recarregar a página: o servidor monta o `app.js` de novo a cada pedido.

`npm run dev` não precisa de `npm install`. As dependências do `package.json` (esbuild e Playwright) servem só para minificar e para o teste automático.

## Comandos

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor local em http://127.0.0.1:5173, montando `src/` na hora |
| `npm run build` | Gera `dist/` legível (`app.js`, `app.css`, `index.html`) |
| `npm run build:min` | Gera `dist/` minificado, do tamanho do que está publicado (precisa de `npm install`) |
| `npm run preview` | Minifica e serve `dist/`, para conferir exatamente o que seria publicado |
| `npm run check` | Monta e confere a sintaxe do `app.js` |
| `npm run dados:sincronizar` | Uma rodada de sincronização da pasta `dados/` com o repositório privado dos dados |
| `npm run test:sinc` e `npm run test:sinc-telas` | Testes da sincronização, com um GitHub simulado (o segundo abre dois "celulares" e o computador no navegador) |
| `npm run test:tempo` | Teste do cronômetro de estudo e do quadro de tempo do Desempenho, com relógio simulado |
| `npm run test:cronograma` | Teste do Cronograma: dias que passaram e o que acumula em hoje, com relógio simulado |
| `npm run test:quadro` | Teste do quadro branco dos ramos em tela de tablet, com caneta e dedos simulados |
| `npm run test:podcast` | Teste do podcast do mapa (cobertura dos ramos e as duas vozes), com o Claude e as vozes simulados |
| `npm run test:lembrete` | Teste do lembrete de estudo (horários, aviso com o app fechado e estudo de 5 minutos), com GitHub e avisos simulados |
| `npm run test:videos` | Teste dos vídeos do assunto, com o Google Drive simulado |
| `npm run test:incidencia` | Teste da incidência por ramo e por banca, com um relatório e uma resposta do Claude simulados |
| `npm run test:smoke` | Abre as 14 telas principais num navegador e confere que carregam sem erro. Usa uma cópia dos dados. Precisa de `npm install` e `npx playwright install chromium` |

## Estrutura

```
src/
  00-vendor.js            React e ReactDOM (não editar)
  10-nucleo-1.js          núcleo: dados, serviço, armazenamento, telas (saída do compilador)
  modulos/                funções novas, em ordem de carga
    20-subtemas-auxiliares.js
    21-radar-da-banca-e-utilitarios.js
    22-entendimento-dos-grifos.js
    23-conquistas.js
    24-flashcards.js
    25-raio-x-dos-erros.js
    26-quadro-do-topico.js
    27-plano-da-semana.js
    28-material-unico-do-subtema.js
    …
    39-pdf-do-assunto.js  PDFs do assunto: leitor e conversa com o Claude
    40-mapa-estudado.js   páginas do mapa estudadas e revisadas, e os gráficos
    43-entendimento-do-ramo.js  entendimento de cada ramo, com sugestão do Claude
    44-incidencia-do-ramo.js  incidência de cada ramo, no total e por banca, pelo relatório em PDF e pela imagem
    45-podcast-do-mapa.js  aba Podcast do mapa: um episódio por página, escrito pelo Claude e lido em voz alta
    46-apresentacao.js    aba Apresentação do mapa: um filme interativo por página, pronto ou gerado pelo Claude
    49-quadro-branco.js   quadro branco de cada ramo, na aba Explicações do mapa
    50-videos-do-assunto.js  vídeos do assunto, guardados no Google Drive do aluno
    51-lembrete.js        lembrete no celular e estudo de 5 minutos
  apresentacoes/          apresentações prontas, uma página HTML cada, e _motor.html, o motor das geradas (entram no app.js pelo build)
  90-nucleo-2.js          resto do núcleo: Material, Erros, Professor, Desempenho, Adicionar, rotas
  app.css                 estilos
  index.html              trecho de página publicado no claude.ai
dev/
  server.mjs              servidor local (sem dependências)
  claude-shim.js          simula o window.claude do claude.ai
  index.html              página do modo local
lembrete/                 lembrete de estudo: escolhe a pergunta e manda o aviso (servidor)
sinc/                     sincronização dos dados com um repositório privado do GitHub
scripts/build.mjs         junta src/ em dist/
testes/smoke.mjs          teste rápido das telas
dados/                    SEUS DADOS (fora do git): banco e imagens
publicado-v29/            cópia exata do que está publicado no claude.ai
vendor/pdfjs/             pdf.js, o leitor de PDF (não editar)
docs/                     arquitetura, funcionalidades e imagens das ideias
AGENTS.md                 instruções para o agente do Antigravity
```

Os arquivos de `src/` **não são módulos independentes**: são pedaços de um único arquivo, concatenados em ordem alfabética. Todos compartilham o mesmo escopo. Por isso um módulo pode chamar funções do núcleo (`W()`, `ot()`, `Z()`), e a ordem dos arquivos importa. Detalhes em [docs/ARQUITETURA.md](docs/ARQUITETURA.md).

## Recursos com IA (API do Claude)

No claude.ai, o Audis usa o Claude da sua conta. Fora de lá, ele chama a API do Claude com uma chave sua. **A API é cobrada por uso**, separada da assinatura do claude.ai: crie a chave e ponha créditos em https://platform.claude.com.

A conversa com a API fica em `ia/claude.mjs` (SDK oficial). O app pede três níveis, e cada um tem modelo e esforço próprios:

| Nível | Usado em | Padrão |
|---|---|---|
| rápido | corrigir flashcard, classificar erros | `claude-haiku-5-5`, esforço `low` |
| padrão | análise de questão, leitura de imagem, plano, trilha | `claude-opus-5-5`, esforço `medium` |
| complexo | análise "aprofundada" | `claude-opus-5-5`, esforço `high` |

Para gastar menos, troque o nível padrão para `claude-sonnet-5-5` (variáveis `AUDIS_MODELO_*` e `AUDIS_ESFORCO_*`, veja `.env.example`).

**No computador:** copie `.env.example` para `.env`, preencha `ANTHROPIC_API_KEY`, rode `npm install` uma vez e reinicie `npm run dev`.

**No celular (Vercel):** em vercel.com, no projeto, abra Settings › Environment Variables e crie `ANTHROPIC_API_KEY` (a chave) e `AUDIS_SENHA` (uma senha que você inventa). Faça um novo deploy (Deployments › ⋯ › Redeploy). No app, abra "Dados neste aparelho", digite a senha e toque em "Salvar e testar". A senha existe porque o endereço é público: sem ela, qualquer pessoa com o link gastaria os seus créditos. A chave nunca sai do servidor.

No GitHub Pages não há servidor, então lá a IA não funciona.

### Vozes da ElevenLabs e do Google para ouvir a Teoria

Sem chave, "Ouvir a teoria" usa a voz do aparelho, de graça. Há duas vozes melhores, e cada uma liga sozinha quando o servidor tem as variáveis dela. Com alguma delas ligada, o leitor usa só as vozes pagas: as do navegador e do aparelho deixam de aparecer no campo "Voz", e se a voz paga falhar a leitura para e avisa (tocar de novo tenta outra vez). A escolha fica guardada no aparelho. Onde não há voz paga (claude.ai, GitHub Pages), continua a voz do aparelho.

**ElevenLabs** (paga por caractere, com conta e chave suas em https://elevenlabs.io):

- `ELEVENLABS_API_KEY`: a chave (no site da ElevenLabs, Developers › API Keys).
- `ELEVENLABS_VOICE_ID`: o id da voz escolhida (em Voices, no menu da voz, "Copy voice ID").

**Google Cloud Text-to-Speech** (cota grátis todo mês, depois paga por caractere):

- `GOOGLE_TTS_API_KEY`: uma chave de API do Google Cloud.
- `GOOGLE_TTS_VOICE` (opcional): o nome da voz. O padrão é `pt-BR-Wavenet-B`. Para ter várias, separe por vírgula (até 8): `pt-BR-Wavenet-B, pt-BR-Chirp3-HD-Kore, Achernar`. Cada uma vira uma opção no campo "Voz" do leitor. Vozes do mesmo tipo dividem a mesma cota grátis.

Cota grátis por mês e preço depois dela (estimativa de 900 caracteres por minuto de leitura; dólar a R$ 5, sem IOF):

| Tipo (exemplo de `GOOGLE_TTS_VOICE`) | Grátis por mês | Depois da cota |
|---|---|---|
| WaveNet (`pt-BR-Wavenet-A` a `E`) | 4 milhões de caracteres, cerca de 74 h | US$ 4 por milhão, cerca de R$ 1,10 por hora |
| Standard (`pt-BR-Standard-A` a `E`) | 4 milhões, cerca de 74 h | US$ 4 por milhão (soa pior que a WaveNet) |
| Neural2 (`pt-BR-Neural2-A` a `C`) | 1 milhão, cerca de 18 h | US$ 16 por milhão, cerca de R$ 4,30 por hora |
| Chirp 3 HD (`pt-BR-Chirp3-HD-Kore`, `pt-BR-Chirp3-HD-Charon`…) | 1 milhão, cerca de 18 h | US$ 30 por milhão, cerca de R$ 8 por hora |

A WaveNet é a que vale mais a pena para estudar. As vozes do Gemini também passam por aqui, mas não têm cota grátis. Na lista de `GOOGLE_TTS_VOICE`, uma voz do Gemini entra só pelo nome (`Achernar`, `Kore`) e usa o modelo de `GOOGLE_TTS_MODEL` (padrão `gemini-2.5-flash-tts`), ou com o modelo na frente (`gemini-2.5-pro-tts:Charon`) e, se quiser, `GOOGLE_TTS_ESTILO` com uma instrução de como ler (por exemplo "Leia como um professor calmo explicando para um aluno"). Mudar a voz, o modelo ou o estilo faz os parágrafos serem pedidos de novo.

Para criar a chave: em https://console.cloud.google.com, crie um projeto, cadastre um cartão em Faturamento (o Google exige; o que passar da cota grátis é cobrado nele automaticamente), ative a "Cloud Text-to-Speech API" em APIs e serviços › Biblioteca e crie a chave em APIs e serviços › Credenciais › Criar credenciais › Chave de API. Vale restringir a chave a essa API ("Restringir chave"). Se quiser um aviso de gasto, crie um orçamento em Faturamento › Orçamentos e alertas.

**No computador:** ponha as variáveis no `.env` e reinicie `npm run dev`. **No Vercel:** crie-as em Settings › Environment Variables, junto com `AUDIS_SENHA` (a mesma senha da IA; não precisa ter a chave do Claude), faça um novo deploy e, no app, digite a senha em "Dados neste aparelho". No GitHub Pages e no claude.ai só existe a voz do aparelho.

O app pede o áudio de um parágrafo por vez (o seguinte só é pedido quando o atual está acabando) e guarda cada um no navegador do aparelho: ouvir de novo o mesmo texto, com a mesma voz e o mesmo modelo, não gasta nada; o leitor mostra quantos caracteres novos foram pedidos na leitura. O que fica guardado vale só para aquele aparelho e some se os dados do site forem limpos; se o texto de um parágrafo mudar, só ele é pedido de novo.

O leitor também mostra quanto foi pedido no mês, somando os aparelhos (fica no banco, em `ouvir/gasto`). Com a voz do Google, mostra quanto resta da cota grátis daquele tipo e avisa quando ela passou. Essa conta é só do que o Audis pediu: se a mesma conta do Google usar a voz em outro lugar, o painel de Faturamento do Google é que vale.

As pontes (`ia/voz.mjs`) foram testadas contra uma ElevenLabs e um Google simulados; o primeiro uso com as suas chaves é o teste real.

Sem chave, o app funciona normalmente e esconde o que depende de IA.

A ponte foi testada contra uma API simulada (formato dos pedidos, rodadas com ferramentas, imagens, erros, senha). Ainda não rodou contra a API real: o primeiro uso com a sua chave é o teste. Imagens muito pesadas (acima de uns 3 MB) podem não passar pelo limite de envio do Vercel.

## Lembrete de estudo

No **Cronograma**, "Ligar neste aparelho" faz o celular avisar, mesmo com o app fechado, em até três horários por dia (padrão: 8h, 12h e 19h). O aviso traz uma pergunta de um assunto do plano, e o toque abre 5 minutos de estudo.

- **Onde funciona:** só no endereço do Vercel, com a sincronização e a senha ligadas no aparelho. Não precisa de variável nova.
- **Horário:** o Vercel chama `api/lembrete` de hora em hora (`crons` em `vercel.json`, um agendamento por hora do dia). No plano grátis, o aviso pode sair até o fim da hora escolhida.
- **Quando não avisa:** se você já estudou desde o aviso anterior, em dia de folga do Cronograma e a partir do dia da prova.
- **`CRON_SECRET` (opcional):** com essa variável no Vercel, só o próprio Vercel consegue chamar a função.
- Trocar o `AUDIS_GIT_TOKEN` muda a chave dos avisos: abra o app uma vez em cada aparelho para ele se inscrever de novo.

## Vídeos do assunto

Na página de cada assunto do edital, o cartão **Vídeos do assunto** guarda o link das suas aulas em MP4. O arquivo fica no seu Google Drive; o Audis guarda só o link, que sincroniza com os outros dados.

- **Quem vê:** quem decide é o Drive. Com o Acesso geral do arquivo em "Restrito" e ninguém na lista, só a sua conta abre o vídeo, mesmo que alguém tenha o link.
- **Como toca:** no player do Drive, em tela cheia dentro do app. O navegador precisa estar com a sua conta Google conectada. Navegadores que bloqueiam cookies de terceiros podem não mostrar um vídeo privado dentro do app; nesse caso, use "Abrir no Google Drive", no topo do player.
- **Onde funciona:** precisa de internet. No claude.ai o player não carrega.

## PDFs do assunto

Na página de cada assunto do edital, o cartão **PDFs do assunto** guarda PDFs (por exemplo, o caderno do TEC impresso em PDF). Cada PDF abre numa tela com o leitor e a conversa com o Claude: lado a lado no computador, em abas "Ler" e "Conversar" no celular.

- **Leitor:** as páginas são desenhadas na resolução da tela (nítidas no celular), com zoom até 400% (botões ou pinça; no computador, Ctrl + roda do mouse ou pinça do trackpad) e "ir para a página". No computador, "Esconder a conversa" deixa o PDF na largura toda, bom para páginas deitadas. Usa o pdf.js, guardado em `vendor/pdfjs/`.
- **Conversa:** o Claude lê o texto do PDF (tirado uma vez, quando o PDF é guardado; inteiro até uns 400 mil caracteres, o que cobre um relatório de 99 páginas com 171 questões comentadas) e cita as páginas e as questões ("Nº N no caderno" e código Q… no relatório de estudo); tocar em "pág. N" leva o leitor até ela. Há atalhos prontos (temas que mais caem, pegadinhas, resumo, "me teste"). O pedido liga o cache da API, então as perguntas seguintes sobre o mesmo PDF custam bem menos que a primeira.
- **Onde funciona:** computador e Vercel (com IA); no GitHub Pages, só o leitor. No claude.ai não há pdf.js: o PDF abre no leitor do navegador e a conversa fica escondida.
- **Tamanho:** até 25 MB. Acima de uns 2 MB o arquivo não sincroniza pelo Vercel e fica só no aparelho onde foi guardado. PDF só de imagens (escaneado, sem texto) abre no leitor, mas o Claude não consegue lê-lo.

## Páginas do mapa estudadas e revisadas

Em cada página de um mapa, logo abaixo dos botões da página, há **Marcar página como estudada** e **Marcar revisão de hoje** (tocar de novo no mesmo dia desfaz a revisão). As abas das páginas ganham um ponto (claro: estudada; escuro: revisada) e o cabeçalho do mapa mostra quantas páginas estão estudadas e revisadas. A tela **Mapas** mostra o andamento das páginas: total, uma barra por disciplina e as últimas 8 semanas. O **Edital** mostra o mesmo para as páginas dos mapas ligados aos assuntos ("Mapas do edital"), no cabeçalho de cada disciplina e em cada quadro.

## Seus dados

`dados/` é uma cópia do banco do artefato tirada em 23/11/2026:

- `dados/db/pages/`: o acervo principal (questões, material, erros, análises, histórico, missões).
- `dados/db/fcards/`, `rxerr/`, `quadro/`, `plano/`: dados dos Flashcards, do Raio-X, do Quadro e do Plano da semana.
- `dados/assets/`: as 2 imagens coladas no Quadro.

Pontos de atenção:

- **O modo local e o claude.ai não se sincronizam.** O que você estudar em um não aparece no outro. Já o computador e o celular (endereço do Vercel) podem se sincronizar: veja "Sincronizar celular, computador e git".
- `dados/` e `.env` estão no `.gitignore`. São dados pessoais de estudo; não suba para repositório público.
- No modo local, as preferências de tela (filtros, sessão de flashcards do dia) ficam no `localStorage` do navegador em `127.0.0.1:5173`, separadas das do claude.ai.

## Sincronizar celular, computador e git

O que você preenche no celular (questões, erros, mapas, teoria, flashcards, ciclo, imagens do Quadro) sobe sozinho para um **repositório privado seu no GitHub**, e o computador recebe. O caminho de volta é igual. Cada envio vira um commit, então o git guarda o histórico de tudo.

Este repositório (`audis-lab`) é público, por isso os dados **não** ficam nele: ficam num repositório à parte, privado. O app confere isso e se recusa a enviar para um repositório público.

### Ligar (uma vez)

1. **Crie o repositório dos dados.** No GitHub: New repository, nome `audis-dados`, **Private**, sem README.
2. **Crie o token.** GitHub › Settings › Developer settings › Fine-grained tokens › Generate new token. Em "Repository access", escolha "Only select repositories" e marque só `audis-dados`. Em "Permissions › Repository permissions", ponha **Contents: Read and write**. Copie o token.
3. **No Vercel** (Settings › Environment Variables), crie `AUDIS_GIT_TOKEN` (o token) e `AUDIS_GIT_REPO` (`seu-usuario/audis-dados`), além de `AUDIS_SENHA` se ainda não existir. Faça um novo deploy.
4. **No celular**, abra o app. Se a senha já está no aparelho, o primeiro envio começa sozinho (o rodapé mostra "Sincronizando…" e depois "Sincronizado às …"). Se não, abra "Dados neste aparelho", digite a senha e toque em "Salvar e testar". **Comece pelo celular que tem os dados mais completos**: o primeiro aparelho a sincronizar é o que enche o repositório.
5. **No computador**, ponha as mesmas duas variáveis no `.env` (`AUDIS_GIT_TOKEN` e `AUDIS_GIT_REPO`) e rode:

   ```bash
   npm run dados:sincronizar -- --receber
   ```

   Isso troca a pasta `dados/` pela cópia da nuvem. Antes, a pasta atual inteira é copiada para `dados-antes-de-receber-<data>/`, então nada se perde. Se quiser o contrário (vale a cópia do computador), use `--enviar`.

### Depois de ligado

- **Celular:** cada gravação sobe em poucos segundos. Ao abrir o app, ele busca primeiro o que mudou nos outros aparelhos. Sem internet, as mudanças ficam guardadas no aparelho e sobem quando a internet volta; o rodapé mostra quantas faltam.
- **Computador:** com `npm run dev` aberto no navegador, acontece o mesmo. Sem abrir o app, `npm run dados:sincronizar` faz uma rodada.
- **Git:** o histórico fica no repositório `audis-dados` (um commit por envio, com "celular" ou "computador" na mensagem). Os arquivos têm o mesmo formato da pasta `dados/`: `db/<coleção>/<id>.json` e `assets/<id>.<ext>`.
- **Os dois mudaram a mesma coisa:** o app junta. No acervo (questões, erros, material), vale registro por registro, e no mesmo registro vale o mais recente. Nos outros documentos (um mapa, uma teoria), junta campo por campo; se os dois mudaram o mesmo campo, vale o do aparelho que está sincronizando, e a outra versão continua no histórico do git.
- **Aparelho novo:** abra o endereço, digite a senha em "Dados neste aparelho" e ele recebe tudo.
- **Carregar um pacote** em "Dados neste aparelho" troca o banco do aparelho; a sincronização então pergunta qual cópia vale (a do aparelho ou a da nuvem).

O que **não** sincroniza: o artefato do claude.ai (lá a página não acessa a internet), o endereço do GitHub Pages (não tem servidor para guardar o token) e as preferências de tela de cada navegador (filtros, sessão de flashcards do dia, áudio da ElevenLabs e do Google já ouvido).

Limites: uma imagem acima de uns 2 MB não passa pelo Vercel e fica só no aparelho (a tela avisa). A ponte foi testada contra um GitHub simulado (`npm run test:sinc` e `npm run test:sinc-telas`); o primeiro uso com o seu token é o teste real.

## Abrir pelo GitHub Pages (celular)

A cada envio para a `main`, o GitHub publica o app em https://thiagotcg59.github.io/audis-lab/ (`.github/workflows/pages.yml`).

Lá não existe servidor. Os arquivos de `pages/` fazem o papel dele dentro do navegador: `sw.js` responde aos mesmos pedidos que `dev/server.mjs` e guarda tudo no IndexedDB do aparelho (`armazem.js`). O app e o simulador `dev/claude-shim.js` são os mesmos.

- **Os dados não vão para o GitHub.** Leve-os num pacote: `npm run dados:empacotar` gera `pacotes/audis-dados-AAAA-MM-DD.json.gz`; no celular, abra `…/audis-lab/dados.html` e carregue o arquivo.
- **Cada aparelho tem a sua cópia.** No GitHub Pages nada se sincroniza. No endereço do Vercel, dá para ligar a sincronização (seção acima).
- **Faça cópias.** Se o navegador limpar os dados do site, o estudo feito ali se perde. Em `dados.html`, "Baixar cópia dos dados" gera um pacote igual.
- **Trazer de volta ao computador:** `node scripts/empacotar-dados.mjs --abrir <pacote> dados-do-celular` cria uma pasta nova (nunca escreve por cima); confira com `AUDIS_DADOS=dados-do-celular npm run dev`.
- **Sem IA:** não há onde guardar uma chave com segurança numa página pública, então os recursos com IA ficam escondidos.
- Para testar antes de enviar: `npm run build:pages` gera `site/`.
- **Instalar como app:** o site tem manifesto e ícones (`pages/manifest.webmanifest`, `pages/icones/`). No Android: menu do Chrome › "Adicionar à tela inicial". No iPhone: Safari › Compartilhar › "Adicionar à Tela de Início". No iPhone o app instalado tem armazenamento separado do Safari: carregue o pacote de dados de dentro do app (link "Dados neste aparelho" no fim da página).
- **Vercel:** `vercel.json` já diz como montar (`site/`). Com o repositório importado em vercel.com, cada envio para a `main` republica sozinho. O endereço do Vercel e o do GitHub Pages guardam dados separados; escolha um para usar.

## Publicar de volta no claude.ai

O artefato continua no ar e pode receber novas versões:

1. Rode `npm run build:min`.
2. Numa conversa com o Claude, envie `dist/app.js` e `dist/app.css` e peça para publicar no artefato do Audis Lab (https://claude.ai/artifact/Bgnsr5SPbQ1zXnHGbBSiUR).

No claude.ai a página não acessa a internet: tudo passa pelo `window.claude`. Qualquer função nova que chame outra API vai funcionar só no modo local.

## Fora do claude.ai, de vez

Para hospedar o Audis por conta própria, o caminho é trocar o simulador por serviços reais: `dev/claude-shim.js` mostra exatamente quais chamadas o app faz (`db`, `sample`, `assets`, `downloads`). Um banco de documentos e um servidor que guarde a chave da IA bastam. O servidor de `dev/` é só para desenvolvimento: não tem login e guarda tudo em arquivos.
