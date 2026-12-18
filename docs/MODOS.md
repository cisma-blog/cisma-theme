# Modos da home e configurações do tema

Tudo aqui se escolhe no Ghost Admin, em *Settings → Design → Customize*, sem mexer em código.
O Ghost gera o nome de cada configuração a partir da chave do tema (sem acentos): por isso
aparecem "Titulo da inscricao", "Faixa 1 formato" etc. As capturas são do conteúdo local,
em 1920×1080 (reduzidas para 1200 px de largura) e num celular de 390×844.

## Abertura

A abertura é o primeiro bloco da home: o destaque (cujo título é a manchete da página) e os
quatro "Mais recentes". Configuração **Abertura**, no grupo da home.

### Tela cheia (padrão)
A manchete e a imagem do destaque ocupam a primeira tela inteira. À esquerda, rótulo da
editoria, manchete grande, resumo e autoria, a partir do alto; à direita, a imagem, da altura
da tela. Os "Mais recentes" vêm logo abaixo, lado a lado, sem imagem, fora da primeira tela.
A manchete cresce o quanto cabe na coluna: títulos curtos ficam enormes; um título de 150
caracteres continua o maior texto da página.

**Quando usar:** quando o destaque merece a capa sozinho e tem uma boa imagem.

### Clássica
Imagem inteira (3:2), rótulo, manchete e autoria à esquerda; "Mais recentes" numa coluna à
direita; tudo na primeira tela. A coluna do destaque se ajusta à altura da tela.

**Quando usar:** em dias de várias notícias, quando os quatro seguintes precisam aparecer de
cara. A manchete é menor que na Tela cheia (em telas baixas, menor que os nomes das faixas).

No celular, os dois modos são iguais: imagem, manchete, resumo, autoria e "Mais recentes" em lista.

### Imagem da abertura
Configuração **Imagem da abertura**, nos dois modos:
- **Preencher** (padrão): a imagem enche o quadro e é recortada pelo terço de cima, onde
  costumam ficar rostos e títulos. Na Tela cheia o quadro tem a altura da tela, então imagens
  verticais perdem bastante em cima e embaixo.
- **Inteira:** a imagem toda, centrada no quadro, sem recorte; o que sobra fica no fundo
  secundário. Para imagens verticais, mapas, gráficos e capas de livro.

### Destaque
Configuração **Destaque**:
- **Mais recente** (padrão): o post publicado por último.
- **Marcado como destaque:** o post mais novo marcado como destaque no editor do post
  (*Feature this post*). "Mais recentes" são os 4 mais novos que não sejam ele. Sem nenhum post
  marcado, vale o mais recente.

## Faixas de editoria

Abaixo da abertura, cinco faixas, uma por editoria, cada uma cabendo inteira numa tela, uma depois da outra, com o mesmo respiro entre elas. Para cada faixa:
**Faixa N** (o slug da tag da editoria, ex.: `brasil`) e **Faixa N formato**. Cada faixa precisa
de uma editoria diferente. Os posts da abertura não aparecem nas faixas, e nenhum post se repete
em qualquer combinação de formatos: todos mostram o começo da mesma lista da editoria. As faixas,
"Mais recentes" e "Todos os textos" ficam na coluna do site, a mesma das páginas de editoria e de
autor, então as margens não mudam de uma seção para outra; só a abertura é mais larga (88% da tela, até 88 rem;
em telas de até ~1300 px, a mesma largura da coluna), centrada no mesmo eixo. Em telas baixas, a imagem das faixas Três com imagem e o título das faixas Só títulos
diminuem para caber numa tela.

### Destaque com lista (padrão das faixas 1 e 5)
Um destaque com imagem à esquerda e mais quatro textos em lista, com miniaturas, à direita
(5 textos). **Quando usar:** editorias com muito movimento, em que um texto puxa os outros.

### Três com imagem (padrão das faixas 2 e 4)
Três textos lado a lado, com imagem, título e resumo. **Quando usar:** editorias com boas imagens e textos de peso parecido.

### Só títulos (padrão da faixa 3)
Seis textos sem imagem, em três colunas e duas fileiras, com resumo. **Quando usar:**
editorias de debate e opinião, ou quando as imagens são fracas.

## Todas as configurações do tema

São 19. A cor de destaque não está aqui: fica em *Settings → Brand → Accent color*. As demais
cores são as dos temas claro e escuro do próprio tema.

| Grupo | Configuração | Valores | O que faz |
|---|---|---|---|
| Site | Tema inicial | Claro (padrão), Escuro, Seguir o sistema | Tema de quem ainda não escolheu no menu; a escolha do leitor prevalece. Limite conhecido: leitores que já tinham o cookie de preferências de versões anteriores ficam no tema gravado nele (quase sempre claro) até escolher no menu |
| Site | Listas | Duas colunas, Três colunas (padrão), Quatro colunas, Lista, Lista alternada | Formato das listas nas páginas de editoria, de autor e em "Todos os textos". Na primeira página da editoria, o texto mais recente abre em destaque largo, acima da lista em qualquer formato: texto à esquerda, imagem à direita. Nas grades, nenhuma linha fica pela metade: se sobra um card no fim, ele ocupa a linha inteira, com a imagem ao lado do texto; se sobram dois (ou três, em Quatro colunas), dividem a linha |
| Site | Fotos dos autores | ligado (padrão) / desligado | Fotos dos autores na página de autor e no fim dos posts; desligado, as iniciais |
| Site | Titulo da inscricao | texto; padrão "Receba o Cisma no seu e-mail" | Título das caixas de inscrição (fim dos posts e rodapé); vazio, o padrão |
| Home | Abertura | Tela cheia (padrão), Clássica | Desenho da abertura (acima) |
| Home | Imagem da abertura | Preencher (padrão), Inteira | Recorte ou não da imagem do destaque |
| Home | Destaque | Mais recente (padrão), Marcado como destaque | Qual post abre a home |
| Home | Faixa 1 … Faixa 5 | slug da tag; padrão brasil, mundo, esquerda, teoria-e-historia, cultura | Editoria de cada faixa, na ordem |
| Home | Faixa 1 formato … Faixa 5 formato | Destaque com lista, Três com imagem, Só títulos | Formato de cada faixa (acima) |
| Post | Barra de progresso | ligado (padrão) / desligado | Barra fina no topo que mostra quanto do texto já foi lido |
| Post | Capitular | ligado (padrão) / desligado | Letra capitular no primeiro parágrafo |
