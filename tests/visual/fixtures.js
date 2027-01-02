// Deterministic offline visual regression fixtures: neutral geometric SVGs, real Ghost templates, and frozen-clock mounting.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import Handlebars from 'handlebars';
import { ROOT, renderGhostTemplate } from '../helpers/ghost-hbs.mjs';
import { fulfillBuiltAssets, waitForSettled } from '../component/render.js';

const ORIGIN = 'https://cisma.test';
const FIXED_ISO = '2026-06-15T12:00:00Z';

// Matches exact semantic color tokens from theme/assets/css/base/variables.css.
const TOKENS = {
    inkLight: '#2c2420',
    inkDark: '#ece3d8',
    accentLight: '#c03a4a',
    accentDark: '#e36b78',
};

const LOGO_W = 140;
const LOGO_H = 36;
const END_MARK_SIZE = 24;

function buildLogoInner(inkAttr, cutAttr) {
    return [
        `<rect x="2" y="4" width="28" height="28" rx="2" ${inkAttr} />`,
        `<path d="M9 27L21 9H25L13 27Z" ${cutAttr} />`,
        `<rect x="42" y="9" width="3.5" height="18" ${inkAttr} />`,
        `<rect x="42" y="9" width="13" height="3.2" ${inkAttr} />`,
        `<rect x="42" y="16.5" width="10" height="3.2" ${inkAttr} />`,
        `<path fill-rule="evenodd" d="M70 9A9 9 0 1 0 70 27A9 9 0 1 0 70 9ZM70 12.5A5.5 5.5 0 1 1 70 23.5A5.5 5.5 0 1 1 70 12.5Z" ${inkAttr} />`,
        `<rect x="85" y="9" width="3.5" height="18" ${inkAttr} />`,
        `<rect x="85" y="23.8" width="13" height="3.2" ${inkAttr} />`,
        `<rect x="104" y="9" width="3.5" height="18" ${inkAttr} />`,
        `<path fill-rule="evenodd" d="M122.5 9A9 9 0 1 0 122.5 27A9 9 0 1 0 122.5 9ZM122.5 12.5A5.5 5.5 0 1 1 122.5 23.5A5.5 5.5 0 1 1 122.5 12.5Z" ${inkAttr} />`,
        `<circle cx="122.5" cy="18" r="2.6" ${cutAttr} />`,
        `<rect x="134.5" y="23.8" width="3.5" height="3.2" ${cutAttr} />`,
    ].join('');
}

function buildEndMarkInner(accentAttr = '') {
    const attr = accentAttr ? ` ${accentAttr}` : '';
    return `<path d="M12 1L15 9L23 12L15 15L12 23L9 15L1 12L9 9Z"${attr} />`;
}

function buildStandaloneSvg(width, height, inner) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${inner}</svg>`;
}

export const SYNTHETIC_SVGS = {
    logoLight: buildStandaloneSvg(LOGO_W, LOGO_H, buildLogoInner(`fill="${TOKENS.inkLight}"`, `fill="${TOKENS.accentLight}"`)),
    logoDark: buildStandaloneSvg(LOGO_W, LOGO_H, buildLogoInner(`fill="${TOKENS.inkDark}"`, `fill="${TOKENS.accentDark}"`)),
    endMarkLight: buildStandaloneSvg(END_MARK_SIZE, END_MARK_SIZE, buildEndMarkInner(`fill="${TOKENS.accentLight}"`)),
    endMarkDark: buildStandaloneSvg(END_MARK_SIZE, END_MARK_SIZE, buildEndMarkInner(`fill="${TOKENS.accentDark}"`)),
    heroLandscape: buildStandaloneSvg(1200, 800, [
        '<rect width="1200" height="800" fill="#e8dfd3" />',
        '<rect y="0" width="1200" height="440" fill="#d9cfc2" />',
        '<circle cx="920" cy="210" r="96" fill="#c03a4a" fill-opacity="0.88" />',
        '<path d="M0 520L260 340L520 490L810 310L1200 500V800H0Z" fill="#7c6e65" />',
        '<path d="M0 600L340 430L640 570L940 420L1200 560V800H0Z" fill="#4f453f" />',
        '<rect x="140" y="610" width="920" height="10" fill="#faf6f1" fill-opacity="0.45" />',
        '<rect x="0" y="720" width="1200" height="80" fill="#2c2420" />',
    ].join('')),
    cardThumb: buildStandaloneSvg(600, 400, [
        '<rect width="600" height="400" fill="#e6dcd0" />',
        '<rect x="0" y="250" width="600" height="150" fill="#6f6259" />',
        '<rect x="84" y="96" width="160" height="220" fill="#2c2420" />',
        '<rect x="276" y="136" width="240" height="180" fill="#8b2635" fill-opacity="0.9" />',
        '<circle cx="436" cy="92" r="34" fill="#c03a4a" />',
        '<rect x="116" y="130" width="96" height="12" fill="#faf6f1" fill-opacity="0.7" />',
        '<rect x="116" y="160" width="70" height="12" fill="#faf6f1" fill-opacity="0.5" />',
    ].join('')),
    authorAvatar: buildStandaloneSvg(300, 300, [
        '<rect width="300" height="300" fill="#d9cfc2" />',
        '<circle cx="150" cy="112" r="54" fill="#4f453f" />',
        '<path d="M46 286C54 218 96 184 150 184C204 184 246 218 254 286Z" fill="#2c2420" />',
        '<rect x="112" y="246" width="76" height="8" fill="#c03a4a" />',
    ].join('')),
};

export const SYNTHETIC_OVERLAY_PARTIALS = {
    'site/logo': `<svg class="logo{{#if class}} {{class}}{{/if}}" viewBox="0 0 ${LOGO_W} ${LOGO_H}" width="${LOGO_W}" height="${LOGO_H}" aria-hidden="true">${buildLogoInner('class="logo__ink"', 'class="logo__cut"')}</svg>`,
    'post/end-mark': `<svg viewBox="0 0 ${END_MARK_SIZE} ${END_MARK_SIZE}" width="${END_MARK_SIZE}" height="${END_MARK_SIZE}" aria-hidden="true">${buildEndMarkInner()}</svg>`,
};

const SVG_ROUTES = new Map([
    ['/fixtures/logo-light.svg', SYNTHETIC_SVGS.logoLight],
    ['/fixtures/logo-dark.svg', SYNTHETIC_SVGS.logoDark],
    ['/fixtures/end-mark-light.svg', SYNTHETIC_SVGS.endMarkLight],
    ['/fixtures/end-mark-dark.svg', SYNTHETIC_SVGS.endMarkDark],
    ['/fixtures/hero-landscape.svg', SYNTHETIC_SVGS.heroLandscape],
    ['/fixtures/card-thumb.svg', SYNTHETIC_SVGS.cardThumb],
    ['/fixtures/author-avatar.svg', SYNTHETIC_SVGS.authorAvatar],
]);

// Load real DB-backed partials that ghost-hbs.mjs stubs by default.
const REAL_EXTRA_PARTIALS = [
    'feed/archive',
    'page/body',
    'post/author-avatar',
    'post/related',
    'post/related-collect',
    'post/related-fetch',
    'post/related-query',
    'post/related-render',
];

const extraPartialCache = new Map();

function loadExtraPartials() {
    if (!extraPartialCache.size) {
        extraPartialCache.set('font-preload', '');
        for (const name of REAL_EXTRA_PARTIALS) {
            extraPartialCache.set(name, readFileSync(path.join(ROOT, 'theme/partials', `${name}.hbs`), 'utf8'));
        }
    }
    return Object.fromEntries(extraPartialCache);
}

const SECTIONS = {
    brasil: { name: 'Brasil', slug: 'brasil', url: `${ORIGIN}/categoria/brasil/`, description: 'Reportagens, análises e ensaios sobre política, economia e vida pública no Brasil.' },
    mundo: { name: 'Mundo', slug: 'mundo', url: `${ORIGIN}/categoria/mundo/`, description: 'Cobertura internacional, geopolítica e debates contemporâneos fora do país.' },
    esquerda: { name: 'Esquerda', slug: 'esquerda', url: `${ORIGIN}/categoria/esquerda/`, description: 'Ideias, disputas programáticas e memória das organizações populares.' },
    cultura: { name: 'Cultura', slug: 'cultura', url: `${ORIGIN}/categoria/cultura/`, description: 'Literatura, cinema, arquitetura e crítica cultural.' },
};

const SECONDARY_TAGS = {
    economia: { name: 'Economia', slug: 'economia', url: `${ORIGIN}/tag/economia/`, visibility: 'public' },
    democracia: { name: 'Democracia', slug: 'democracia', url: `${ORIGIN}/tag/democracia/`, visibility: 'public' },
    memoria: { name: 'Memória', slug: 'memoria', url: `${ORIGIN}/tag/memoria/`, visibility: 'public' },
};

const AUTHORS = {
    helena: {
        name: 'Helena Duarte',
        slug: 'helena-duarte',
        url: `${ORIGIN}/autor/helena-duarte/`,
        profile_image: '/fixtures/author-avatar.svg',
        bio: 'Pesquisadora em história urbana e editora de ensaios políticos. Escreve sobre arquivos públicos, trabalho e cultura material.',
        location: 'São Paulo',
        website: 'https://example.org/helena-duarte',
        mastodon: 'social.example/@helena',
    },
    marcos: {
        name: 'Marcos Oliveira',
        slug: 'marcos-oliveira',
        url: `${ORIGIN}/autor/marcos-oliveira/`,
        profile_image: '/fixtures/author-avatar.svg',
        bio: 'Jornalista internacional e tradutor de livros de economia política.',
        location: 'Recife',
        website: 'https://example.org/marcos-oliveira',
    },
};

function makePost({
    id,
    slug,
    title,
    custom_excerpt,
    section,
    secondaryTags = [],
    internalTags = [],
    author = AUTHORS.helena,
    published_at,
    feature_image = '/fixtures/card-thumb.svg',
    feature_image_alt = 'Ilustração geométrica editorial',
    feature_image_caption = '',
    reading_time = 6,
    featured = false,
    html = '',
}) {
    const publicPrimary = { ...section, visibility: 'public' };
    const tags = [publicPrimary, ...secondaryTags, ...internalTags];
    return {
        id,
        slug,
        title,
        url: `${ORIGIN}/${slug}/`,
        custom_excerpt,
        excerpt: custom_excerpt,
        primary_tag: publicPrimary,
        tags,
        authors: [author],
        primary_author: author,
        published_at,
        updated_at: published_at,
        feature_image,
        feature_image_alt,
        feature_image_caption,
        reading_time,
        featured,
        html,
        content: new Handlebars.SafeString(html),
    };
}

const POST_BODY_HTML = `
<p>Os arquivos públicos brasileiros atravessam uma transição silenciosa entre o papel catalogado e a preservação digital distribuída. Quando municípios e universidades reorganizam seus acervos, a pergunta deixa de ser apenas técnica e passa a envolver quem define os critérios de acesso, permanência e memória coletiva[1].</p>
<p>Em cidades médias, bibliotecas comunitárias frequentemente ocupam o espaço deixado por institutos desativados. A leitura pausada de documentos locais ajuda a reconstruir cadeias produtivas, transformações urbanas e alianças que raramente chegam às sínteses nacionais.</p>
<blockquote><p>Um arquivo não preserva apenas o passado: ele delimita o vocabulário com que uma sociedade consegue imaginar o próprio presente.</p></blockquote>
<h2>Infraestrutura editorial e continuidade</h2>
<p>Garantir que periódicos independentes permaneçam legíveis daqui a vinte anos exige formatos abertos, indexação clara e governança transparente sobre cópias de segurança[2]. Sem esse cuidado cotidiano, o debate público encolhe para o ritmo volátil das plataformas comerciais.</p>
<p>Ao adotar sistemas enxutos de publicação, redações menores ganham autonomia sobre tipografia, ritmo de leitura e longevidade dos textos. O resultado aparece na experiência concreta de quem acompanha séries longas, traduções comentadas e ensaios com aparato documental completo.</p>
<p>[1]: Ver inventário anual de fundos documentais municipais publicado em 2025 pelo consórcio interuniversitário de arquivos históricos.</p>
<p>[2]: Sobre padrões de preservação de periódicos digitais e formatos estáticos, consulte as diretrizes técnicas de arquivamento de longo prazo.</p>
<h2>Referências</h2>
<p>ALMEIDA, Renato. <em>Arquivos públicos e democracia cotidiana</em>. São Paulo: Editora Horizonte, 2024.</p>
<p>MENDES, Clara. <em>Notas sobre preservação editorial e cultura impressa</em>. Belo Horizonte: Oficina do Texto, 2025.</p>
`.trim();

const PAGE_BODY_HTML = `
<p>Este caderno reúne reportagens, ensaios e traduções dedicados ao debate público, à história contemporânea e à crítica cultural. Os textos são publicados em ritmo regular, com foco em leitura atenta e referências verificáveis.</p>
<h2>Critérios editoriais</h2>
<p>Cada dossiê combina contextualização histórica, checagem documental e edição rigorosa. Traduções trazem sempre a identificação da publicação original, a data de origem e o registro de autorização correspondente.</p>
<h2>Conselho e contato</h2>
<p>A edição é mantida por pesquisadoras, tradutores e jornalistas independentes. Sugestões de pauta, correções factuais e pedidos de republicação podem ser enviados pelo endereço institucional da redação.</p>
`.trim();

const FEATURED_POST = makePost({
    id: 'post-101',
    slug: 'arquivos-publicos-e-memoria-editorial',
    title: 'Arquivos públicos, leitura lenta e a infraestrutura da memória editorial',
    custom_excerpt: 'Como redações independentes e acervos municipais constroem formatos duráveis para preservar reportagens, ensaios e traduções.',
    section: SECTIONS.brasil,
    secondaryTags: [SECONDARY_TAGS.economia, SECONDARY_TAGS.democracia],
    internalTags: [
        { name: '#original-author', slug: 'hash-original-author', description: 'Clara Mendes', visibility: 'internal' },
        {
            name: '#fonte-publicacao',
            slug: 'hash-fonte-publicacao',
            description: 'Revista Horizonte | Notes on Civic Archives | https://example.org/civic-archives | 2026-04-12 | Reprinted with editorial permission.',
            visibility: 'internal',
        },
    ],
    author: AUTHORS.helena,
    published_at: '2026-06-14T10:00:00Z',
    feature_image: '/fixtures/hero-landscape.svg',
    feature_image_alt: 'Composição geométrica de paisagem em tons de papel, ocre e carmim',
    feature_image_caption: 'Ilustração editorial em formas geométricas — Arquivo do Caderno.',
    reading_time: 8,
    featured: true,
    html: POST_BODY_HTML,
});

const ALL_POSTS = [
    FEATURED_POST,
    makePost({
        id: 'post-102',
        slug: 'industria-local-e-orcamento-metropolitano',
        title: 'Indústria local e orçamento metropolitano na década seguinte',
        custom_excerpt: 'Novas alianças regionais redefinem prioridades de investimento urbano e transporte coletivo.',
        section: SECTIONS.brasil,
        secondaryTags: [SECONDARY_TAGS.economia],
        author: AUTHORS.marcos,
        published_at: '2026-06-12T09:00:00Z',
        reading_time: 5,
    }),
    makePost({
        id: 'post-103',
        slug: 'diplomacia-energetica-no-atlantico-sul',
        title: 'Diplomacia energética no Atlântico Sul e os novos acordos costeiros',
        custom_excerpt: 'O redesenho das rotas comerciais altera o equilíbrio entre exportadores de energia limpa e cadeias logísticas.',
        section: SECTIONS.mundo,
        secondaryTags: [SECONDARY_TAGS.economia],
        author: AUTHORS.marcos,
        published_at: '2026-06-10T08:00:00Z',
        reading_time: 7,
    }),
    makePost({
        id: 'post-104',
        slug: 'cadernos-de-traducao-e-circulacao-de-ideias',
        title: 'Cadernos de tradução e a circulação de ideias entre hemisférios',
        custom_excerpt: 'Pequenas editoras sustentam o diálogo intelectual fora dos grandes circuitos comerciais.',
        section: SECTIONS.cultura,
        secondaryTags: [SECONDARY_TAGS.memoria],
        author: AUTHORS.helena,
        published_at: '2026-06-08T14:00:00Z',
        reading_time: 6,
    }),
    makePost({
        id: 'post-105',
        slug: 'assembleias-de-bairro-e-planejamento-participativo',
        title: 'Assembleias de bairro e o retorno do planejamento participativo',
        custom_excerpt: 'Experiências recentes demonstram como conselhos locais encurtam a distância entre técnica e voto.',
        section: SECTIONS.brasil,
        secondaryTags: [SECONDARY_TAGS.democracia],
        author: AUTHORS.helena,
        published_at: '2026-06-06T11:00:00Z',
        reading_time: 4,
    }),
    // Additional Brasil posts populating Band 1 (Lead with list: 1 lead + 4 list) and Related Posts.
    makePost({
        id: 'post-106',
        slug: 'ferrovias-regionais-e-integracao-de-cidades',
        title: 'Ferrovias regionais e a integração lenta das cidades do interior',
        custom_excerpt: 'Estudos de viabilidade apontam como corredores ferroviários reduzem desigualdades logísticas fora das capitais.',
        section: SECTIONS.brasil,
        secondaryTags: [SECONDARY_TAGS.economia, SECONDARY_TAGS.democracia],
        author: AUTHORS.helena,
        published_at: '2026-06-04T10:00:00Z',
        feature_image: '/fixtures/hero-landscape.svg',
        reading_time: 9,
    }),
    makePost({
        id: 'post-107',
        slug: 'bibliotecas-municipais-em-rede-digital',
        title: 'Bibliotecas municipais constroem catálogos em rede aberta',
        custom_excerpt: 'Padronização de metadados permite consultar coleções inteiras em navegadores simples.',
        section: SECTIONS.brasil,
        secondaryTags: [SECONDARY_TAGS.memoria, SECONDARY_TAGS.democracia],
        author: AUTHORS.marcos,
        published_at: '2026-06-02T10:00:00Z',
        reading_time: 5,
    }),
    makePost({
        id: 'post-108',
        slug: 'universidades-estaduais-e-pesquisa-climatica',
        title: 'Universidades estaduais ampliam estações de pesquisa climática',
        custom_excerpt: 'Novas séries históricas fortalecem o acompanhamento de secas e enchentes.',
        section: SECTIONS.brasil,
        secondaryTags: [SECONDARY_TAGS.economia],
        author: AUTHORS.helena,
        published_at: '2026-05-30T10:00:00Z',
        reading_time: 6,
    }),
    makePost({
        id: 'post-109',
        slug: 'habitacao-social-no-centro-historico',
        title: 'Habitação social nos centros históricos volta à pauta urbana',
        custom_excerpt: 'Projetos de reabilitação evitam deslocamento de moradores antigos.',
        section: SECTIONS.brasil,
        secondaryTags: [SECONDARY_TAGS.democracia],
        author: AUTHORS.marcos,
        published_at: '2026-05-28T10:00:00Z',
        reading_time: 7,
    }),
    makePost({
        id: 'post-110',
        slug: 'economia-solidaria-e-feiras-permanentes',
        title: 'Economia solidária e feiras permanentes em municípios de médio porte',
        custom_excerpt: 'Cooperativas agrícolas reduzem intermediários e consolidam compras públicas.',
        section: SECTIONS.brasil,
        secondaryTags: [SECONDARY_TAGS.economia],
        author: AUTHORS.helena,
        published_at: '2026-05-25T10:00:00Z',
        reading_time: 5,
    }),
    // Additional Mundo posts populating Band 2 (Three with image: 3 cards).
    makePost({
        id: 'post-111',
        slug: 'cidades-portuarias-e-transicao-industrial',
        title: 'Cidades portuárias encaram a próxima etapa da transição industrial',
        custom_excerpt: 'Planejadores comparam incentivos fiscais e qualificação profissional em três continentes.',
        section: SECTIONS.mundo,
        secondaryTags: [SECONDARY_TAGS.economia],
        author: AUTHORS.marcos,
        published_at: '2026-05-22T10:00:00Z',
        reading_time: 6,
    }),
    makePost({
        id: 'post-112',
        slug: 'imprensa-cooperativa-na-europa-meridional',
        title: 'Imprensa cooperativa ganha fôlego na Europa meridional',
        custom_excerpt: 'Assinaturas recorrentes sustentam redações enxutas voltadas ao jornalismo investigativo.',
        section: SECTIONS.mundo,
        secondaryTags: [SECONDARY_TAGS.democracia],
        author: AUTHORS.helena,
        published_at: '2026-05-19T10:00:00Z',
        reading_time: 5,
    }),
    makePost({
        id: 'post-113',
        slug: 'museus-publicos-e-restituicao-de-acervos',
        title: 'Museus públicos revisam protocolos de restituição de acervos',
        custom_excerpt: 'Comissões bilaterais criam cronogramas públicos de pesquisa e devolução documental.',
        section: SECTIONS.mundo,
        secondaryTags: [SECONDARY_TAGS.memoria],
        author: AUTHORS.marcos,
        published_at: '2026-05-15T10:00:00Z',
        reading_time: 8,
    }),
];

function createSiteData({ lang, useNativeBrandSettings }) {
    return {
        title: 'Caderno Editorial',
        description: 'Ensaios, reportagens e traduções sobre vida pública e cultura',
        url: ORIGIN,
        locale: lang,
        mastodon: 'social.example/@editorial',
        ...(useNativeBrandSettings ? { logo: '/fixtures/logo-light.svg' } : {}),
        navigation: [
            { label: 'Brasil', url: `${ORIGIN}/categoria/brasil/` },
            { label: 'Mundo', url: `${ORIGIN}/categoria/mundo/` },
            { label: 'Esquerda', url: `${ORIGIN}/categoria/esquerda/` },
            { label: 'Cultura', url: `${ORIGIN}/categoria/cultura/` },
        ],
        secondary_navigation: [
            { label: 'Sobre', url: `${ORIGIN}/sobre/` },
            { label: 'Expediente', url: `${ORIGIN}/expediente/` },
        ],
    };
}

function createCustomData({ useNativeBrandSettings }) {
    return {
        initial_theme: 'Light',
        feed_layout: 'Three columns',
        author_photos: true,
        opening_layout: 'Full screen',
        opening_image_fit: 'Fill',
        lead_post: 'Latest',
        band_1: 'brasil',
        band_1_layout: 'Lead with list',
        band_2: 'mundo',
        band_2_layout: 'Three with image',
        band_3: '',
        band_4: '',
        band_5: '',
        reading_progress: true,
        drop_cap: true,
        ...(useNativeBrandSettings ? {
            dark_logo: '/fixtures/logo-dark.svg',
            end_mark: '/fixtures/end-mark-light.svg',
            dark_end_mark: '/fixtures/end-mark-dark.svg',
        } : {}),
    };
}

function parseExcludeIds(rawValue) {
    if (!rawValue) return new Set();
    return new Set(String(rawValue).split(',').map((s) => s.trim()).filter(Boolean));
}

function createVisualHelpers() {
    return {
        page(options) {
            return this?.page ? options.fn(this.page) : '';
        },
        get(resource, options) {
            const limit = options?.hash?.limit ? parseInt(options.hash.limit, 10) : 6;
            const rawFilter = String(options?.hash?.filter ?? '');
            let items = [];

            if (resource === 'tags') {
                const owner = options?.data?.root?.post ?? this;
                const primarySlug = owner?.primary_tag?.slug;
                const tags = Array.isArray(owner?.tags) ? owner.tags : [];
                items = tags.filter((t) => (t.visibility ?? 'public') === 'public' && t.slug !== primarySlug).slice(0, limit);
            } else if (resource === 'posts') {
                if (rawFilter.includes('featured:true')) {
                    items = ALL_POSTS.filter((p) => p.featured).slice(0, limit);
                } else if (this?.section_slug !== undefined) {
                    // Post related-posts cascade (post/related-fetch.hbs passes literal {{...}} inside filter).
                    const excludeIds = parseExcludeIds(this.exclude);
                    const secSlugs = Array.isArray(this.sec) ? new Set(this.sec.map((t) => t.slug)) : null;
                    const negateSection = this.section_prefix === '-';
                    items = ALL_POSTS.filter((p) => {
                        if (excludeIds.has(p.id)) return false;
                        const matchesSection = p.primary_tag?.slug === this.section_slug;
                        if (negateSection ? matchesSection : !matchesSection) return false;
                        if (this.with_tags && secSlugs?.size) {
                            const hasShared = p.tags.some((t) => (t.visibility ?? 'public') === 'public' && secSlugs.has(t.slug));
                            if (!hasShared) return false;
                        }
                        return true;
                    }).slice(0, limit);
                } else {
                    // Homepage section band (home/band.hbs passes slug/exclude on current context).
                    const slug = this?.slug;
                    const excludeIds = parseExcludeIds(this?.exclude);
                    items = ALL_POSTS.filter((p) => p.primary_tag?.slug === slug && !excludeIds.has(p.id)).slice(0, limit);
                }
            }

            if (items.length > 0) {
                return options.fn({ [resource]: items }, { data: options.data, blockParams: [items] });
            }
            return options.inverse ? options.inverse(this) : '';
        },
    };
}

function buildRenderOptions({ useOverlayPartials, useNativeBrandSettings, lang }) {
    const partials = {
        ...loadExtraPartials(),
        ...(useOverlayPartials ? SYNTHETIC_OVERLAY_PARTIALS : {}),
    };
    return {
        lang,
        site: createSiteData({ lang, useNativeBrandSettings }),
        custom: createCustomData({ useNativeBrandSettings }),
        partials,
        helpers: createVisualHelpers(),
    };
}

/**
 * Render all 8 core Ghost templates using real Handlebars partials and deterministic fixtures.
 */
export function buildVisualPages({
    useOverlayPartials = true,
    useNativeBrandSettings = false,
    lang = 'pt-BR',
} = {}) {
    const base = buildRenderOptions({ useOverlayPartials, useNativeBrandSettings, lang });
    const brasilPosts = ALL_POSTS.filter((p) => p.primary_tag.slug === 'brasil');
    const helenaPosts = ALL_POSTS.filter((p) => p.primary_author.slug === AUTHORS.helena.slug);
    const archivePosts = ALL_POSTS.slice(0, 6);

    const staticPage = {
        slug: 'sobre',
        title: 'Sobre o Caderno',
        custom_excerpt: 'Política editorial, critérios de tradução e formas de contato.',
        url: `${ORIGIN}/sobre/`,
        html: PAGE_BODY_HTML,
        content: new Handlebars.SafeString(PAGE_BODY_HTML),
    };

    const pagination = { page: 1, pages: 3, prev: null, next: 2, total: 28 };

    return {
        home: {
            url: `${ORIGIN}/`,
            html: renderGhostTemplate('home.hbs', {
                ...base,
                layout: 'default.hbs',
                context: ['home', 'index'],
                data: { posts: ALL_POSTS.slice(0, 5) },
            }),
        },
        post: {
            url: FEATURED_POST.url,
            html: renderGhostTemplate('post.hbs', {
                ...base,
                layout: 'default.hbs',
                context: ['post'],
                data: { post: FEATURED_POST },
            }),
        },
        page: {
            url: staticPage.url,
            html: renderGhostTemplate('custom-masthead.hbs', {
                ...base,
                layout: 'default.hbs',
                context: ['page'],
                data: { page: staticPage },
            }),
        },
        tag: {
            url: SECTIONS.brasil.url,
            html: renderGhostTemplate('tag.hbs', {
                ...base,
                layout: 'default.hbs',
                context: ['tag'],
                data: { tag: SECTIONS.brasil, posts: brasilPosts.slice(0, 7), pagination },
            }),
        },
        author: {
            url: AUTHORS.helena.url,
            html: renderGhostTemplate('author.hbs', {
                ...base,
                layout: 'default.hbs',
                context: ['author'],
                data: { author: AUTHORS.helena, posts: helenaPosts.slice(0, 6), pagination },
            }),
        },
        archive: {
            url: `${ORIGIN}/textos/`,
            html: renderGhostTemplate('archive.hbs', {
                ...base,
                layout: 'default.hbs',
                context: ['index'],
                data: { posts: archivePosts, pagination },
            }),
        },
        'error-404': {
            url: `${ORIGIN}/nao-encontrado/`,
            html: renderGhostTemplate('error-404.hbs', {
                ...base,
                layout: 'default.hbs',
                context: ['error'],
                data: { statusCode: 404 },
            }),
        },
        error: {
            url: `${ORIGIN}/erro/`,
            html: renderGhostTemplate('error.hbs', {
                ...base,
                context: ['error'],
                data: { statusCode: 500 },
            }),
        },
    };
}

/**
 * Render the post template with unmodified v1.5.0 fallback brand partials (wordmark + asterisk glyph).
 */
export function buildFallbackBrandPage({ lang = 'pt-BR' } = {}) {
    return buildVisualPages({ useOverlayPartials: false, useNativeBrandSettings: false, lang }).post;
}

/**
 * Mount a rendered visual page offline with frozen clock, seeded theme cookie, and settled fonts/images.
 */
export async function mountVisualPage(page, { html, url, theme = 'light', viewport = { width: 1280, height: 800 } }) {
    await page.setViewportSize(viewport);

    await page.addInitScript((fixedIso) => {
        const RealDate = Date;
        const fixedMs = RealDate.parse(fixedIso);

        function FrozenDate(...args) {
            if (!new.target) return new RealDate(fixedMs).toString();
            return args.length === 0 ? new RealDate(fixedMs) : new RealDate(...args);
        }

        Object.setPrototypeOf(FrozenDate, RealDate);
        FrozenDate.prototype = RealDate.prototype;
        FrozenDate.now = () => fixedMs;
        FrozenDate.parse = RealDate.parse;
        FrozenDate.UTC = RealDate.UTC;
        globalThis.Date = FrozenDate;
    }, FIXED_ISO);

    const context = page.context();
    await context.clearCookies();
    if (theme === 'dark') {
        await context.addCookies([{
            name: 'cisma_leitura',
            value: encodeURIComponent(JSON.stringify({ theme: 'dark' })),
            url: ORIGIN,
        }]);
    }

    await page.route('**/*', (route) => {
        const parsed = new URL(route.request().url());
        if (parsed.origin !== ORIGIN) {
            return route.abort();
        }
        if (parsed.pathname === '/count.js') {
            return route.fulfill({ contentType: 'application/javascript', body: '' });
        }
        if (SVG_ROUTES.has(parsed.pathname)) {
            return route.fulfill({ contentType: 'image/svg+xml', body: SVG_ROUTES.get(parsed.pathname) });
        }
        return fulfillBuiltAssets(route, { html });
    });

    await page.goto(url, { waitUntil: 'load' });
    await page.evaluate(async () => {
        const imgs = [...document.images];
        for (const img of imgs) {
            if (img.loading === 'lazy') img.loading = 'eager';
        }
        await Promise.all(imgs.map((img) => (
            img.complete && img.naturalWidth > 0
                ? Promise.resolve()
                : new Promise((resolve, reject) => {
                    img.addEventListener('load', resolve, { once: true });
                    img.addEventListener('error', () => reject(new Error(`Failed to load image: ${img.currentSrc || img.src}`)), { once: true });
                })
        )));
        await Promise.all(imgs.map((img) => img.decode?.().catch(() => {})));
    });
    await waitForSettled(page);
}
