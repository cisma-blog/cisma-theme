# Cisma

Tema para [Ghost](https://ghost.org) 6, feito para o [cisma.blog](https://cisma.blog): leitura
longa, tipografia cuidada e navegação sem recarregar a página.

**Versão:** 1.0.0 · **Ghost:** 6.x · **Licença:** MIT

## Sumário
- [Recursos](#recursos)
- [Começo rápido](#começo-rápido)
- [Desenvolvimento](#desenvolvimento)
- [Testes](#testes)
- [Deploy e releases](#deploy-e-releases)
- [Configuração no Ghost Admin](#configuração-no-ghost-admin)
- [Estrutura do repositório](#estrutura-do-repositório)
- [Contribuindo](#contribuindo)
- [Documentação](#documentação)

## Recursos
- **Revista, não blog.** Home como sumário: abertura com o destaque e "Mais recentes", depois
  uma faixa por editoria (Brasil, Mundo, Esquerda, Teoria e história, Cultura), sem post
  repetido. Páginas de editoria em `/categoria/<slug>/` e o arquivo em `/textos/`.
- **Tipografia de revista.** Libre Caslon Display nos títulos, Source Serif 4 no texto, Libre
  Franklin nos rótulos. O desenho inteiro está no [DESIGN.md](DESIGN.md).
- **Cabeçalho único** que vai da capa (logo grande, lema e data) à barra compacta conforme a
  página rola, sem pulo de layout; menu ☰ numa gaveta com editorias, Sobre e tema Claro | Escuro.
- **Post editorial.** Capitular, olho, divisória "∗ ∗ ∗", marca de fim, crédito da imagem, notas
  `[1]`/`[^1]` com ida e volta, tags, autor e "Mais em {editoria}". Traduções com "Por {original} ·
  Tradução de {tradutor}" e o crédito da fonte no cabeçalho.
- **Ajustes de leitura ("Aa").** Só em posts e páginas: tamanho do texto, margens e espaçamento,
  aplicados ao artigo inteiro antes da primeira pintura.
- **Tema claro ou escuro**, claro de início (o inicial é configurável no Admin); a escolha do
  leitor prevalece.
- **Navegação sem recarregar** ([Swup](https://swup.js.org)), com `<head>` e classes do
  `<body>` sincronizados. Uma aba aberta durante um deploy recarrega sozinha quando a versão
  do tema muda.
- **Controle pelo Admin.** 19 configurações: abertura da home, editoria e formato de cada faixa,
  formato das listas, tema inicial, título da inscrição, capitular, barra de progresso.
- **Acessibilidade.** Contraste AA nos dois temas (testado), foco visível, alvos de toque de 40 px,
  `prefers-reduced-motion`.
- **Privacidade.** As fontes (Libre Caslon Display, Source Serif 4, Libre Franklin, JetBrains Mono)
  são servidas pelo próprio tema, sem CDN de fontes. As preferências de leitura ficam num cookie
  do próprio site (com `localStorage` de reserva) e nunca saem do navegador.
- **Desempenho.** Um CSS e um JS por página, minificados e versionados pelo `{{asset}}`
  do Ghost, com cache de longo prazo seguro.

## Começo rápido
Requisitos: [Node.js](https://nodejs.org) (a versão do [`.nvmrc`](.nvmrc), via nvm) e `zip`.

```bash
git clone git@github.com:mateusforli/cisma.git && cd cisma
npm install
npm run zip          # gera dist/cisma.zip
```

Envie o `dist/cisma.zip` em *Ghost Admin → Settings → Design → Change theme → Upload*.

## Desenvolvimento
O Ghost local, na mesma versão da produção, é instalado em `../local/`, pasta-irmã deste
[Estrutura](#estrutura-do-repositório).

```bash
npm run local:setup  # uma vez: instala o Ghost local e liga o tema
npm run dev          # build contínuo + Ghost em http://localhost:2368 (admin em /ghost)
```

| Script | O que faz |
|---|---|
| `npm run dev` | Build em watch + Ghost local |
| `npm run build` | `theme/assets/{css,js}` → `theme/assets/built/` (bundle único, carimbado com o commit) |
| `npm run zip` | Build + `dist/cisma.zip` (só templates e `assets/built`) |
| `npm run local:start` · `stop` · `restart` · `log` | Ghost local. Depois de mudar um `.hbs`, rode `restart` |
| `npm test` | Testes dos scripts + contraste + build + gscan + e2e: **rode antes de cada commit** |

O build falha com **qualquer** aviso do esbuild sobre o CSS (ex.: uma chave sobrando, um `@import`
quebrado), e aí deixa `theme/assets/built/` como estava. Um aviso desses quase sempre significa
CSS que o navegador descartaria em silêncio, às vezes levando junto as regras seguintes; falhar
cedo impede que ele chegue ao zip de produção. A mensagem do esbuild diz o arquivo e a linha.

As regras de código (CSS, JS, Handlebars, comentários, acessibilidade) estão no

## Testes
| Comando | Cobre |
|---|---|
| `npm run test:unit` | `node --test` dos scripts: o build reprova aviso do esbuild e troca `built/` sem deixar arquivo faltando |
| `npm run test:contrast` | Contraste AA (4,5:1) dos tokens de cor nos dois temas; `-- --accent=#864343` testa a cor do Admin |
| `npm run test:theme` | [gscan](https://github.com/TryGhost/gscan), o validador oficial de temas do Ghost |
| `npm run test:e2e` | Playwright, em desktop e celular (Pixel 7), contra o Ghost local |

Os testes e2e conferem:
- que a navegação pelo Swup tem o mesmo resultado do carregamento direto (CSS calculado, título, canonical);
- notas de rodapé;
- barra de progresso;
- cabeçalho (capa e barra compacta, sem pulo de layout) e gaveta ☰;
- home (modos da abertura e das faixas, nenhum post repetido, cabe na tela em vários tamanhos);
- post (capitular, olho, marca de fim, tradução) e páginas de editoria, autor e Sobre;
- recarga quando a versão dos assets muda.

Relatório de falhas: `tests/.output/report` (`npx playwright show-report tests/.output/report`).

## Deploy e releases
```
branch → PR ──► CI: build + gscan + zip
            merge na main ──► Deploy: publica no cisma.blog ──► Release (se a versão mudou)
```

- **CI** ([`ci.yml`](.github/workflows/ci.yml)): roda em todo PR e bloqueia tema que o gscan reprove.
- **Deploy** ([`deploy.yml`](.github/workflows/deploy.yml)): publica pela Admin API a cada push na `main`.
- **Release**: quando a `version` do [`theme/package.json`](theme/package.json) ainda não
  tem tag, o deploy cria `vX.Y.Z` com o `cisma.zip` anexado. Para lançar uma versão, suba
  o número e registre a mudança no [ROADMAP](docs/ROADMAP.md).
- **Configurações renomeadas (versão com as configurações em português):** as chaves de
  `config.custom` mudaram, e o Ghost descarta os valores salvos das chaves antigas. Depois de
  publicar, confira em *Design → Customize* as faixas, os formatos e as listas: tudo volta ao padrão.
- **Conferir o que está no ar**: o `built/main.js` publicado começa com
  `/*! cisma-build <sha> */`.
- **Rotas e redirecionamentos** não vão no zip: [`routes.yaml`](routes.yaml) e
  [`redirects.yaml`](redirects.yaml) são enviados à mão em *Settings → Advanced → Labs*.

Secrets do repositório (*Settings → Secrets and variables → Actions*):

| Secret | Conteúdo |
|---|---|
| `GHOST_ADMIN_API_URL` | `https://cisma.blog` |
| `GHOST_ADMIN_API_KEY` | Admin API key de uma integração dedicada ao deploy (*Settings → Integrations*) |

## Configuração no Ghost Admin
Em *Settings → Design → Customize*. A cor de destaque fica em *Settings → Brand → Accent color*;
as demais cores são as do tema (claro e escuro), sem ajuste no Admin.

| Grupo | Configuração | O que faz |
|---|---|---|
| Site | Tema inicial | "Claro" (padrão), "Escuro" ou "Seguir o sistema", para quem ainda não escolheu no menu; a escolha do leitor prevalece |
| Site | Listas | Como os textos aparecem nas páginas de editoria, de autor e em "Todos os textos" |
| Site | Fotos dos autores | Fotos dos autores na página de autor e no fim dos posts (desligado: iniciais) |
| Site | Titulo da inscricao | Título das caixas de inscrição (fim dos posts e rodapé); vazio, "Receba o Cisma no seu e-mail" |
| Home | Abertura | "Tela cheia" ou "Clássica" |
| Home | Imagem da abertura | "Preencher" (recorta para encher o quadro) ou "Inteira" (a imagem toda, sem recorte) |
| Home | Destaque | "Mais recente" ou "Marcado como destaque" (o post mais novo marcado como destaque no editor; sem nenhum, o mais recente) |
| Home | Faixa 1 … Faixa 5 | Slug da editoria de cada faixa, na ordem em que aparecem; cada faixa precisa de um slug diferente |
| Home | Faixa N formato | "Destaque com lista", "Três com imagem" ou "Só títulos" |
| Post | Barra de progresso, Capitular | Barra de leitura no topo e letra capitular no primeiro parágrafo |

Nenhum post se repete na home, em qualquer combinação de formatos. Os modos, com capturas, e a
lista completa das configurações estão em [docs/MODOS.md](docs/MODOS.md).

### Navegação e editorias
Em *Settings → Navigation*: na principal, as cinco editorias, com as URLs `/categoria/brasil/`,
`/categoria/mundo/`, `/categoria/esquerda/`, `/categoria/teoria-e-historia/` e
`/categoria/cultura/`; na secundária, Sobre (`/sobre/`). A editoria de um texto é sempre a
**primeira tag** dele; as demais tags vêm depois e aparecem só no fim do post.

### Como marcar uma tradução
1. **Autor do post no Ghost = o tradutor.** Assim a tradução aparece na página de quem traduziu.
2. **Tags:** a editoria em primeiro, depois a tag pública **Traduções**.
3. **Autor original:** uma tag interna `#original-<slug-do-autor>` (ex.: `#original-gilbert-achcar`),
   cuja **descrição** é o nome do autor por extenso ("Gilbert Achcar"). Crie a tag em
   *Tags → Internal tags* e preencha a descrição lá: o tema mostra a descrição, não o nome da tag.
   Vale para organizações (`#original-npa`, descrição "NPA") e para vários autores (uma tag para
   cada um).
4. **Crédito da fonte:** termine o texto com uma divisória (`---` no editor) e um parágrafo curto (menos de 280 caracteres),
   por exemplo "Publicado em *Jacobin* no dia …". Ele sobe para o cabeçalho, abaixo da autoria, e
   a divisória some.

O resultado é a linha "Por Gilbert Achcar · Tradução de {tradutor}" no post e nos cards.

## Estrutura do repositório
```text
cisma/
├── theme/                 # O tema (único conteúdo do zip)
│   ├── *.hbs, partials/   # Templates
│   ├── assets/css/        # base/ (tokens) · components/ · layouts/ · screen.css (entrada)
│   ├── assets/js/         # main.js (entrada) · modules/
│   ├── assets/built/      # Gerado pelo build (fora do git)
│   └── package.json       # Configuração do tema (custom settings, image sizes)
├── scripts/build.mjs      # Build (esbuild), watch e zip
├── docs/                  # ROADMAP, MODOS (+ capturas), marca/, routes.yaml, redirects.yaml
├── DESIGN.md              # Desenho do tema: direção, tokens, componentes, movimento
├── .github/               # CI, deploy, Dependabot
```

Este repositório é o `cisma-theme` da organização `cisma-blog`. Na máquina do mantenedor ele
fica ao lado dos outros:

## Contribuindo
1. Crie uma branch a partir da `main` (`feat/...`, `fix/...`).
3. Abra um PR com commits no padrão [Conventional Commits](https://www.conventionalcommits.org/pt-br/).

## Documentação
| Documento | Conteúdo |
|---|---|
| [DESIGN.md](DESIGN.md) | Direção, tokens, componentes, movimento, editorias, limites conhecidos |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Histórico de versões e próximos passos |
| [docs/MODOS.md](docs/MODOS.md) | Modos da home (abertura e faixas), com capturas, e todas as configurações do tema |
| [Ghost Admin brand assets/README.md](Ghost Admin brand assets/README.md) | Logo, cores da marca, favicon e ícones |

## Licença
[MIT](theme/package.json).
