# DESIGN.md: o desenho do tema Cisma

O que o tema é visualmente e por quê. as
configurações do Admin, com capturas, em [docs/MODOS.md](docs/MODOS.md); a marca, em
Ghost Admin brand settings. Os valores citados aqui vivem em
`theme/assets/css/base/variables.css`: em caso de diferença, vale o arquivo.

## Direção

O produto do cisma.blog são os textos. O tema tem de fazer quem chega querer ler, com a leitura
de uma revista sóbria, de tipografia forte, em que a forma empresta autoridade ao conteúdo.

- **Referências:** New Yorker, New Left Review, piauí, Granta, Dissent, Jacobin, Spectre e Revista
  Retomada (esta pela organização em editorias).
- **Revista, não blog:** a home é um sumário por editoria; o post tem cabeçalho editorial,
  capitular, olho, divisória e marca de fim.
- **Recusados:** Playfair Display (clichê), metadados na fonte do sistema, scroll-snap, cabeçalho
  que se esconde sozinho, dossiês, séries e formatos (ensaio, nota…).
- **O que faria o desenho fracassar:** movimento que briga com a rolagem, pulo de layout (no
  cabeçalho ou na carga das fontes), recursos de terceiros que entregam o IP do leitor.

## Tokens

### Cores

Papel, tinta e o vermelho do logo. Só a **cor de destaque** vem do Admin (*Settings → Brand →
Accent color*, hoje `#864343`), posta sobre `--color-accent` no `default.hbs`. Todo o resto são
tokens do tema, com um conjunto claro e um escuro. Todos os pares de texto e fundo passam em AA
(4,5:1) nos dois temas, conferidos por `npm run test:contrast`.

| Token | Claro | Escuro | Uso |
|---|---|---|---|
| `--color-surface` | papel `#faf6f1` | `#171311` | fundo |
| `--color-surface-soft` | `#f3ebe0` | `#221c19` | rodapé, caixas, fundo da imagem "Inteira" |
| `--color-text-main` | tinta `#2c2420` | `#ece3d8` | texto |
| `--color-text-secondary` | `#5e544e` | `#b5a99d` | metadados, legendas |
| `--color-accent` | Admin; padrão `#c03a4a` | `#e36b78` | links, rótulos, capitular, marca de fim, corte do c |
| `--color-border` | `#d9cfc2` | `#3b322c` | filetes |

O padrão `#c03a4a` é o vermelho do kit (`#c43c4c`) no mínimo mais escuro que passa em AA também
sobre `--color-surface-soft`. No escuro, o destaque é um vermelho claro próprio do tema e vence o
valor do Admin.

### Fontes

Todas pelo npm (`@fontsource*`), servidas pelo próprio tema, sem CDN.

| Papel | Fonte | Token |
|---|---|---|
| Títulos, nomes de editoria, olho, capitular | Libre Caslon Display | `--font-display` |
| Texto | Source Serif 4 (variável) | `--font-body` |
| Rótulos, autoria, botões, navegação | Libre Franklin (variável) | `--font-ui` |
| Código | JetBrains Mono | `--font-mono` |

Caslon e Source Serif têm `preload` e fontes de reserva com métricas ajustadas (`size-adjust`,
`ascent-override`), para o texto não pular quando a fonte chega. Rótulos em caixa alta usam
`--tracking-caps` e `--tracking-label`.

### Espaço e medidas

- Espaço: `--space-1` a `--space-16` (0,25 a 4 rem). Tudo em `rem`, que respeita a fonte do leitor.
- Coluna de leitura: `--content-width` (45 rem, ~70 caracteres), ajustável pelo painel "Aa".
- Coluna das páginas: `--max-width` (75 rem), a mesma para conteúdo, faixas da home, editorias,
  autor e rodapé; só a abertura da home é mais larga (`--opening-w`: 88% da tela, até 88 rem,
  nunca mais estreita que a coluna), centrada no mesmo eixo.
- Margem lateral: `--gutter` (1,5 rem; 1 rem no celular). Alvo de toque: `--touch-target` (40 px).
- Imagens: sempre com `aspect-ratio` (3:2 nos cards) e recorte pelo terço de cima
  (`--image-focus: 50% 30%`), onde costumam ficar rostos e títulos.
- Na home, o texto escala com a coluna (`cqi`, consultas de contêiner) e com a altura da tela
  (`svh`), com `clamp()` segurando o piso legível (`--fs-home-*`).

### Geometria do cabeçalho

| Token | Valor (desktop / celular) | O que é |
|---|---|---|
| `--bar-h` | 3,5 rem | barra compacta |
| `--sections-h` | 2,25 rem / 40 px | linha de editorias (no celular, a própria área de toque) |
| `--mast-h` | 15 rem / 10,5 rem | capa acima das editorias |
| `--logo-h` | 2,25 rem | logo na barra, com folga de ≥ 0,5 rem em cima e embaixo |
| `--logo-scale` | 4,15 / 2,35 | quanto o logo cresce na capa |
| `--logo-drop` | 2 rem / 1,2 rem | quanto o logo desce na capa |
| `--travel` | `--mast-h` − `--bar-h` | rolagem até compactar |
| `--header-height` | `--bar-h` + `--sections-h` | onde âncoras e notas param ao rolar |

## Componentes

- **Cabeçalho** (`site-header.hbs`, `header.css`, `header.js`): um só elemento fixo, fora do
  `#swup`, que vai da **capa** (home, editorias, Sobre) à **barra compacta** (posts e demais
  páginas, já compacta de início). À esquerda, ☰ e busca; à direita, "Entrar" e "Inscrever-se"
  (com membro, "Minha conta"; no celular, um ícone de pessoa). Na capa, o logo grande, o lema e a
  data; embaixo, a linha de editorias, que vem da navegação principal do Admin. A editoria atual
  fica em vermelho, também num post (o JS compara com a tag principal).
- **Gaveta ☰** (`drawer.hbs`, `drawer.css`, `navigation.js`): painel à esquerda sobre fundo
  escurecido, com as editorias em Caslon, a navegação secundária (Sobre) e a escolha de tema
  Claro | Escuro (`aria-pressed`). Fecha com Esc, clique fora e ao navegar; devolve o foco ao ☰.
- **Card** (`card.hbs`, `card.css`): variantes `lead` (destaque), `image`, `list` (miniatura) e
  `title` (sem imagem). Rótulo da editoria em Franklin vermelho, título em Caslon, resumo em
  itálico, autoria com tempo de leitura. No hover, só a imagem cresce 2% dentro do quadro.
- **Faixa** (`home-band.hbs`, `band.css`): uma por editoria na home, com o nome em Caslon,
  "Ver todos →" e filete grosso; formatos Destaque com lista, Três com imagem e Só títulos,
  escolhidos no Admin. Nenhum post se repete na home (os da abertura saem das faixas).
- **Abertura da home** (`home-edicao.hbs`, `home.css`): o título do destaque é o `<h1>` da página.
  Modos Tela cheia e Clássica, descritos no [docs/MODOS.md](docs/MODOS.md).
- **Post** (`post.hbs`, `article-header.hbs`, `post.css`, `post-parser.js`): cabeçalho
  centralizado (editoria, título em Caslon, linha fina em itálico, autoria "Por … · data · N min
  de leitura"); imagem 3:2 mais larga que o texto, com o crédito embaixo; capitular vermelha em
  Caslon (opcional no Admin); olho = citação alternativa do editor (`kg-blockquote-alt`), em
  Caslon, entre filetes; divisória `hr` como "∗ ∗ ∗" em vermelho; marca de fim = o corte vermelho
  do c, depois da última palavra; notas e referências com ida e volta; no fim, tags secundárias,
  autor, "Mais em {editoria}" e inscrição. O painel "Aa" (régua editorial) ajusta tamanho,
  margens e espaçamento só do artigo.
- **Rodapé** (`site-footer.hbs`, `footer.css`): inscrição ("Receba o Cisma no seu e-mail", ou o
  título do Admin), logo e lema, editorias, links institucionais e "© {ano} Cisma". Nos posts, a
  inscrição do rodapé some, porque o post já tem a sua.

## Movimento

- Só `transform` e `opacity`. Nada muda de altura, então não há pulo de layout.
- **Cabeçalho:** um progresso `--p` (0 = capa, 1 = compacto) sai de `scrollY ÷ --travel`, calculado
  em `requestAnimationFrame` com listener passivo. O fundo e as editorias sobem no ritmo da
  página, o logo encolhe para o centro da barra, lema e data esmaecem.
- **Gaveta e painel "Aa":** entram desacelerando (`--transition-enter`, 0,22 s) e saem acelerando,
  mais rápido (`--transition-exit`, 0,18 s).
- **Troca de página (Swup):** o conteúdo esmaece ao sair e reaparece já renderizado
  (`--transition-page`).
- **Hover dos cards:** zoom de 1,02 na imagem, dentro do quadro.
- Com `prefers-reduced-motion`, as transições (gaveta, painel, troca de página, hover) somem. O
  cabeçalho não tem animação própria: só acompanha a rolagem que o leitor faz.

## Editorias e tags

- **Editoria:** uma por texto, sempre a **primeira tag** (a principal do Ghost). São cinco:
  `brasil` (Brasil), `mundo` (Mundo), `esquerda` (Esquerda), `teoria-e-historia` (Teoria e
  história), `cultura` (Cultura). Aparece no cabeçalho, nos rótulos dos cards e nas faixas.
- **Rota:** `/categoria/{slug}/` para tags e `/autor/{slug}/` para autores, mais `/textos/` (todos
  os textos), em `routes.yaml`, enviado em *Labs → Routes*. Os endereços
  antigos (`/secao/`, `/tag/`, `/author/`) são levados aos novos por
  `redirects.yaml`. O tema nunca escreve o caminho à mão: usa `{{url}}`.
- **Demais tags** (Palestina, imperialismo…): públicas, sempre depois da editoria, sem destaque;
  aparecem só no fim do post.
- **Tradução:** tag pública "Traduções" (`traducoes`) mais uma tag interna `#original-<slug>` com o
  nome do autor original na descrição. O autor do post no Ghost é o tradutor. A autoria fica
  "Por {original} · Tradução de {tradutor}". Passo a passo para o editor: README, seção
  [Como marcar uma tradução](README.md#como-marcar-uma-tradução).

## Desvios conscientes das skills

As diretrizes gerais de interface web servem de referência padrão. Onde o tema faz
diferente, é de propósito:

- **Crédito sob a imagem do post.** Diretrizes genéricas costumam dispensar legendas. Numa revista, a obra
  ou a foto tem autor, e o crédito (`feature_image_caption`) é obrigação editorial: fica embaixo,
  pequeno e alinhado à direita. Decisão do editor.
- **"Uma seção por tela" só nas faixas da home.** Cada faixa cabe inteira na tela sob a barra
  compacta (a altura da tela é teto, não piso: as faixas seguem uma depois da outra, sem espaço
  vazio forçado). Em posts e páginas o texto corre livre, porque forçar telas cheias brigaria com
  a leitura longa, e porque o scroll-snap já foi recusado.

## Limites conhecidos

- **Gaveta sem trava de rolagem do fundo:** com a gaveta aberta, a página por trás ainda rola
  (no celular, arrastando sobre o fundo escurecido).
- **Cookie antigo de tema:** leitores com o cookie de preferências das versões anteriores ficam no
  tema gravado nele (`"theme":"light"`, quase sempre) até escolher no menu, mesmo que o Admin
  mude o tema inicial.
- **Capa da página Sobre pelo slug:** a capa (cabeçalho expandido) vale para a página de slug
  `sobre`; outra página institucional usa a barra compacta.
- **Busca depende do jsDelivr:** a busca nativa do Ghost (sodo-search) e o Portal são carregados
  pelo core do Ghost a partir do CDN jsdelivr. Dá para servi-los do próprio servidor com
  `sodoSearch.url`/`sodoSearch.styles` e `portal.url` no `config.production.json` (fora do tema;
  tarefa de servidor, no server configuration).
- **Crédito das traduções sobe por JS:** sem JS, ele fica no fim do texto; com JS, há um pequeno
  deslocamento depois da primeira pintura.
