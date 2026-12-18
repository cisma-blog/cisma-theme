# Roadmap - Cisma Theme

## Histórico de Versões

### v1.0.0 (Primeira versão)
*   **Marca:** logo "c fraturado" em SVG inline no cabeçalho e no rodapé, kit em `Ghost Admin settings` (favicon, ícones de aplicativo, apple-touch-icon); marca de fim de texto com o corte vermelho do c.
*   **Tipografia:** Libre Caslon Display nos títulos, Source Serif 4 no texto, Libre Franklin nos rótulos, servidas pelo próprio tema (sem Google Fonts). Fontes de reserva com métricas ajustadas, sem pulo de layout.
*   **Cabeçalho único:** da capa (logo grande, lema e data) à barra compacta conforme a rolagem, só com `transform` e `opacity`; linha de editorias com a atual marcada.
*   **Gaveta ☰:** editorias, Sobre e tema Claro | Escuro, com animação de entrada e saída, Esc e foco devolvido.
*   **Editorias:** Brasil, Mundo, Esquerda, Teoria e história, Cultura, sempre a primeira tag; tags em `/categoria/<slug>/` (`routes.yaml`), endereços antigos redirecionados (`redirects.yaml`); arquivo de todos os textos em `/textos/`. Na editoria, um destaque largo acima da lista.
*   **Home com modos:** abertura Tela cheia ou Clássica, imagem Preencher ou Inteira, destaque mais recente ou marcado; cinco faixas de editoria, cada uma com formato escolhido no Admin (Destaque com lista, Três com imagem, Só títulos), cabendo numa tela, sem post repetido.
*   **Grades que fecham a linha** (editoria, autor e "Todos os textos"), com qualquer número de textos.
*   **Post:** cabeçalho editorial centralizado, crédito da imagem, capitular, olho, divisória "∗ ∗ ∗", notas de rodapé, tags do texto, autor, "Mais em {editoria}" e inscrição.
*   **Tradução:** "Por {original} · Tradução de {tradutor}" a partir de uma tag interna `#original-*`; o crédito da fonte sobe para o cabeçalho.
*   **Painel Aa** em régua editorial: tamanho, margens e espaçamento em passos − / +, guardados num cookie do próprio site e aplicados antes da primeira pintura.
*   **Tema:** Claro e Escuro, claro de início; o inicial é escolhido no Admin, a escolha do leitor prevalece.
*   **Navegação sem recarregar (Swup)**; CSS e JS em um bundle único carimbado com o commit, e uma aba aberta durante um deploy recarrega sozinha.
*   **Acessibilidade e contraste:** contraste AA dos tokens nos dois temas testado no `npm test`; alvos de toque de 40 px; um `<h1>` por página; `prefers-reduced-motion`; foco visível.
*   **Admin:** 19 configurações, com nomes em português. Só a cor de destaque vem de *Brand*; as demais cores são do tema. Guia em `docs/MODOS.md`; desenho em `DESIGN.md`.
*   **Qualidade:** build atômico que falha com qualquer aviso de CSS; testes e2e (Playwright) em desktop e celular; gscan no CI; deploy na `main` e GitHub Release por versão.

---

## Próximos Passos (Backlog Estratégico)

### 1. Internacionalização (i18n)
*   **Objetivo:** Tornar o tema agnóstico de idioma.
*   **Estratégia:** Utilizar a API nativa de tradução do Ghost (`{{t "String"}}`) e criar arquivos JSON em `locales/` (en.json, pt.json, es.json). Isso permite que o usuário mude a língua do site inteiro com um clique no Admin.

### 2. Posts Relacionados Inteligentes
*   **Objetivo:** Melhorar a relevância das sugestões.
*   **Problema:** A lógica atual (`tags:[...]`) é boa, mas o Ghost não ordena por relevância (número de tags em comum).
*   **Estratégia:** Avaliar o uso da **Content API** no cliente (JS) para buscar posts, calcular intersecção de tags e renderizar os cards dinamicamente via JS, permitindo uma recomendação muito mais precisa do que o helper estático do Handlebars permite.

### 3. Otimização de Performance (Core Web Vitals)
*   **Objetivo:** Score 100/100 no Lighthouse.
*   **Ação:** `link rel="preload"` para a fonte do texto e a imagem LCP. Avaliar servir Portal e busca do próprio servidor (hoje vêm do jsDelivr, pelo core do Ghost).

### 4. Acessibilidade (a11y)
*   **Objetivo:** Inclusão total.
*   **Ação:** Auditoria de navegação por teclado (focus states visíveis) e contraste de cores em modo Dark/Light.

### 5. Manipulação de Estilo do Portal
*   **Objetivo:** Personalização do estilo do Portal do Ghost, para que combine com o tema
*   **Estratégia:** Adicionar CSS customizado para o Portal, garantindo que fontes, cores e espaçamentos estejam alinhados com o design do tema Cisma.

### 6. Servidor

---
*Atualizado em: 18 de dezembro de 2026*
