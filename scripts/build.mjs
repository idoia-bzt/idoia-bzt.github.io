import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = name => JSON.parse(fs.readFileSync(path.join(root, 'data', name), 'utf8').replace(/^\uFEFF/, ''));
const site = read('site.json');
const projects = read('projects.json').sort((a, b) => a.order - b.order);
const featuredProjects = projects.filter(p => p.featured).sort((a, b) => Number(a.slug === 'sweatshirt-design') - Number(b.slug === 'sweatshirt-design'));
const media = read('images.json');
const descriptions = read('image-descriptions.json');
const destination = process.argv.includes('--dist') ? path.join(root, 'dist') : root;
const publicFiles = new Set(['css/styles.css', 'js/main.js', 'js/i18n.js', 'assets/favicon.svg', 'assets/videos/dilin/05.mp4']);
const generated = new Map();
const languages = ['en', 'es'];
const localizedPath = (lang, file) => `${lang === 'es' ? 'es/' : ''}${file}`;
const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paragraphs = values => values.map(value => `<p>${escape(value)}</p>`).join('\n');
const projectTitle = (project, lang) => project.displayTitle?.[lang] || project.title;
const slugs = new Set();
for (const p of projects) {
  if (!/^[a-z0-9-]+$/.test(p.slug) || slugs.has(p.slug)) throw new Error(`Invalid or duplicate slug: ${p.slug}`);
  slugs.add(p.slug);
  if (!media[p.slug] || !descriptions[p.slug]) throw new Error(`Missing media or descriptions: ${p.slug}`);
  for (const lang of languages) {
    for (const key of ['subtitle', 'shortDescription', 'description']) {
      if (!p[key]?.[lang]?.length) throw new Error(`Missing ${lang} ${key} for ${p.slug}`);
    }
    if (!site.labels[lang].categories[p.category]) throw new Error(`Unknown category: ${p.category}`);
  }
  for (const item of [media[p.slug].cover, ...media[p.slug].images]) {
    const key = item.group ? `${item.group}:${item.row}:${item.position}` : 'cover';
    if (!descriptions[p.slug][key]?.every(Boolean)) throw new Error(`Missing alternative text: ${p.slug}/${key}`);
    for (const variant of item.variants) {
      if (!variant.src.startsWith(`assets/images/${p.slug}/`) || variant.src.includes('..') || !fs.existsSync(path.join(root, variant.src))) throw new Error(`Missing or unsafe image: ${variant.src}`);
      publicFiles.add(variant.src);
    }
  }
}

function context(lang, file) {
  const current = localizedPath(lang, file);
  const link = target => file === '404.html' ? `/${target}` : path.posix.relative(path.posix.dirname(current), target);
  return { lang, file, current, link, t: site.labels[lang], page: name => link(localizedPath(lang, name)), project: slug => link(localizedPath(lang, `projects/${slug}.html`)) };
}

function picture(p, item, ctx, { eager = false, card = false, columns = 1 } = {}) {
  const key = item.group ? `${item.group}:${item.row}:${item.position}` : 'cover';
  const alt = `${projectTitle(p, ctx.lang)} — ${descriptions[p.slug][key][ctx.lang === 'es' ? 0 : 1]}`;
  // Keep card covers sharp when cropped and on high-density screens.
  const variants = card ? item.variants.filter(v => v.width >= Math.min(960, item.variants.at(-1).width)) : item.variants;
  const fallback = variants.find(v => v.width >= 960) || variants.at(-1);
  const largest = variants.at(-1);
  const sizes = card ? `(max-width: 600px) calc(100vw - 40px), (max-width: 1000px) 45vw, ${ctx.file === 'index.html' ? '45vw' : '30vw'}` :
    columns === 1 ? '(max-width: 1400px) calc(100vw - 48px), 1280px' : `(max-width: 600px) 200px, (max-width: 1400px) ${Math.floor(90 / columns)}vw, ${Math.floor(1280 / columns)}px`;
  const img = `<img src="${escape(ctx.link(fallback.src))}" srcset="${variants.map(v => `${escape(ctx.link(v.src))} ${v.width}w`).join(', ')}" sizes="${sizes}" width="${largest.width}" height="${largest.height}" alt="${escape(alt)}" loading="${eager ? 'eager' : 'lazy'}" decoding="async"${eager ? ' fetchpriority="high"' : ''}>`;
  return { img, alt, full: ctx.link(largest.src) };
}

function cards(list, ctx) {
  return list.map((p, index) => `<a class="project-card" data-project-link="${p.slug}" data-category="${escape(p.category)}" href="${ctx.project(p.slug)}">
    <figure class="project-card__image">${picture(p, media[p.slug].cover, ctx, { card: true, eager: index === 0 }).img}</figure>
    <div class="project-card__body"><h2>${escape(projectTitle(p, ctx.lang))}</h2><p>${escape(ctx.t.categories[p.category])}</p></div>
    ${p.award ? `<p class="project-card__award">${escape(p.award[ctx.lang])}</p>` : ''}
  </a>`).join('\n');
}

function gallery(p, group, ctx) {
  const rows = new Map();
  for (const item of media[p.slug].images.filter(item => item.group === group).sort((a, b) => a.row - b.row || a.position - b.position)) {
    if (!rows.has(item.row)) rows.set(item.row, []);
    rows.get(item.row).push(item);
  }
  return `<div class="gallery">${[...rows].map(([number, items]) => {
    const content = items.map(item => {
      const image = picture(p, item, ctx, { columns: items.length });
      return `<figure class="gallery__item"><a class="gallery__zoom" href="${escape(image.full)}" data-gallery-image aria-label="${escape(ctx.t.enlarge + ': ' + image.alt)}">${image.img}</a></figure>`;
    }).join('\n');
    return `<div class="gallery__row columns-${items.length}" data-row="${number}"${items.length > 1 ? ` role="group" aria-label="${escape(ctx.t.gallery + ' — ' + ctx.t.group[group])}"` : ''}>${content}</div>`;
  }).join('\n')}</div>`;
}

function projectContent(p, ctx) {
  const cover = picture(p, media[p.slug].cover, ctx, { eager: true });
  const sections = p.groups.length > 1;
  return `<article class="project-detail">
    <nav class="breadcrumb" aria-label="${escape(ctx.t.works)}"><a href="${ctx.page('works.html')}">${escape(ctx.t.works)}</a><span>${escape(ctx.t.categories[p.category])}</span></nav>
    <header class="project-hero"><div><p class="eyebrow">${escape(ctx.t.categories[p.category])}</p><h1>${escape(projectTitle(p, ctx.lang))}</h1>${p.description[ctx.lang].length === 1 && p.description[ctx.lang][0] === p.subtitle[ctx.lang] ? '' : `<p class="project-subtitle">${escape(p.subtitle[ctx.lang])}</p>`}${p.award ? `<p class="award">${escape(p.award[ctx.lang])}</p>` : ''}</div><figure class="project-hero__image">${cover.img}</figure></header>
    <section class="project-description section-grid" aria-label="${escape(projectTitle(p, ctx.lang))}"><div class="project-copy">${paragraphs(p.description[ctx.lang])}</div><dl class="meta-list"><div><dt>${escape(ctx.t.year)}</dt><dd>${escape(p.year)}</dd></div><div><dt>${escape(ctx.t.category)}</dt><dd>${escape(ctx.t.categories[p.category])}</dd></div>${p.award ? `<div><dt>${escape(ctx.t.award)}</dt><dd>${escape(p.award[ctx.lang])}</dd></div>` : ''}</dl></section>
    ${sections ? `<div class="section-tabs" data-section-tabs aria-label="${escape(ctx.t.groups)}">${p.groups.map(group => `<a class="filter-button" id="tab-${group}" href="#${group}" data-section-tab="${group}">${escape(ctx.t.group[group])}</a>`).join('')}</div>` : ''}
    ${p.groups.map(group => `<section id="${group === 'main' ? 'gallery-main' : group}" class="section-gallery" data-section-panel="${group}" aria-label="${escape(ctx.t.group[group])}">${sections ? `<h2 class="section-label">${escape(ctx.t.group[group])}</h2>` : ''}${gallery(p, group, ctx)}</section>`).join('')}
    ${p.slug === 'dilin' ? `<figure class="project-video"><video controls playsinline preload="none" width="2576" height="1440" poster="${escape(ctx.link(media[p.slug].images[0].variants.at(-1).src))}" aria-label="${escape(ctx.t.videoText)}"><source src="${ctx.link('assets/videos/dilin/05.mp4')}" type="video/mp4"><a href="${ctx.link('assets/videos/dilin/05.mp4')}">${escape(ctx.t.videoFallback)}</a></video></figure>` : ''}
    <a class="text-link" href="${ctx.page('works.html')}">${escape(ctx.t.all)}</a>
  </article>
  <dialog class="image-viewer" aria-label="${escape(ctx.t.enlarge)}" data-image-viewer><div class="viewer-toolbar"><button type="button" data-viewer-previous aria-label="${escape(ctx.t.previous)}">←</button><p data-viewer-count aria-live="polite"></p><button type="button" data-viewer-next aria-label="${escape(ctx.t.next)}">→</button><button type="button" data-viewer-close>${escape(ctx.t.close)} ×</button></div><img data-viewer-image alt=""></dialog>`;
}

function layout(ctx, { title, description, content, active = '', project, noindex = false }) {
  const { lang, file, t } = ctx;
  const canonical = `${site.url}/${ctx.current}`;
  const og = project ? media[project.slug].cover.variants.at(-1).src : media.mio.cover.variants.at(-1).src;
  const structured = project ? { '@context': 'https://schema.org', '@type': 'CreativeWork', name: projectTitle(project, lang), description, inLanguage: lang, url: canonical, image: `${site.url}/${og}`, creator: { '@type': 'Person', name: site.name }, ...(project.award ? {award:project.award[lang]} : {}) } : {
    '@context':'https://schema.org', '@type': active === 'about' ? 'ProfilePage' : 'WebPage', name:title, description, inLanguage:lang, url:canonical,
    ...(active === 'about' ? { mainEntity: {'@type':'Person',name:site.name,jobTitle:t.role,email:site.email,sameAs:[site.instagram,site.linkedin]} } : {})
  };
  return `<!doctype html>
<!-- Generated by scripts/build.mjs. Edit data files or the shared generator. -->
<html lang="${lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="${escape(description)}">
  <meta name="color-scheme" content="light">
  <meta name="theme-color" content="#f7f6f2">
  <meta name="referrer" content="strict-origin-when-cross-origin">
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; img-src 'self' data:; media-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'">
  ${noindex ? '<meta name="robots" content="noindex,follow">' : `<link rel="canonical" href="${canonical}">`}
  ${languages.map(l => `<link rel="alternate" hreflang="${l}" href="${site.url}/${localizedPath(l, file)}">`).join('\n  ')}
  <link rel="alternate" hreflang="x-default" href="${site.url}/${file}">
  <meta property="og:type" content="website"><meta property="og:title" content="${escape(title)}"><meta property="og:description" content="${escape(description)}"><meta property="og:url" content="${canonical}"><meta property="og:image" content="${site.url}/${og}"><meta property="og:locale" content="${lang === 'es' ? 'es_ES' : 'en_GB'}">
  <meta name="twitter:card" content="summary_large_image">
  <title>${escape(title)}</title>
  <link rel="icon" type="image/svg+xml" href="${ctx.link('assets/favicon.svg')}">
  <link rel="stylesheet" href="${ctx.link('css/styles.css')}">
  <script src="${ctx.link('js/i18n.js')}" defer></script>
  <script src="${ctx.link('js/main.js')}" defer></script>
  <script type="application/ld+json">${JSON.stringify(structured).replace(/</g, '\\u003c')}</script>
</head>
<body data-page="${escape(active)}">
  <a class="skip-link" href="#main">${escape(t.skip)}</a>
  <header class="site-header">
    <a class="brand" href="${ctx.page('index.html')}" aria-label="${active === 'home' ? 'BZT design' : 'Idoia Baztarrika'} — ${escape(t.home)}"><span class="brand-text"><span>${active === 'home' ? 'BZT design' : 'Idoia Baztarrika'}</span><span>${escape(t.role)}</span></span></a>
    <div class="header-controls"><button class="nav-toggle" type="button" data-menu-toggle aria-expanded="false" aria-controls="site-nav">${escape(t.menu)}</button><nav class="lang-switcher" aria-label="${lang === 'es' ? 'Idioma' : 'Language'}">${languages.map(l => `<a class="lang-toggle${l === lang ? ' is-active' : ''}" href="${ctx.link(localizedPath(l,file))}" lang="${l}" hreflang="${l}" data-language="${l}" aria-label="${l === 'es' ? 'Español' : 'English'}"${l === lang ? ' aria-current="true"' : ''}>${l.toUpperCase()}</a>`).join('')}</nav></div>
    <nav class="site-nav" id="site-nav" data-site-nav aria-label="${escape(t.nav)}">${['works','about','contact'].map(page => `<a href="${ctx.page(page + '.html')}"${active === page || (active === 'project' && page === 'works') ? ' aria-current="page"' : ''}>${escape(t[page])}</a>`).join('')}</nav>
  </header>
  <main class="page" id="main" tabindex="-1">${content}</main>
  <footer class="site-footer"><div class="footer-inner"><p>© 2026 ${escape(site.name)}</p><div class="footer-links"><a href="mailto:${site.email}">${escape(t.email)}</a><a href="${site.instagram}" target="_blank" rel="noopener noreferrer">Instagram</a><a href="${site.linkedin}" target="_blank" rel="noopener noreferrer">LinkedIn</a></div></div></footer>
</body>
</html>\n`;
}

for (const lang of languages) {
  const t = site.labels[lang];
  const page = (file, options) => { const ctx = context(lang, file); generated.set(ctx.current, layout(ctx, {...options, content:options.content(ctx)})); };
  page('index.html', {title:`BZT design — ${t.role}`, description:t.homeIntro, active:'home', content:ctx => `<section class="hero" aria-labelledby="home-title"><div><p class="eyebrow">${escape(t.eyebrow)}</p><h1 id="home-title">BZT design</h1><p class="hero-intro">${escape(t.homeIntro)}</p><div class="hero__links"><a href="${ctx.page('works.html')}">${escape(t.viewWorks)}</a><a href="${ctx.page('about.html')}">${escape(t.aboutMe)}</a></div></div><aside class="hero__aside"><p>${escape(t.homeAside)}</p><p>${escape(site.location[lang])}</p></aside></section><section aria-labelledby="selected-works"><div class="section-heading"><h2 id="selected-works">${escape(t.selected)}</h2><a class="text-link" href="${ctx.page('works.html')}">${escape(t.all)}</a></div><div class="project-grid project-grid--home">${cards(featuredProjects,ctx)}</div></section>`});
  page('works.html', {title:`${t.works} — Idoia Baztarrika`,description:t.worksIntro,active:'works',content:ctx => `<header class="page-title"><p class="eyebrow">${escape(t.all)}</p><h1>${escape(t.works)}</h1><p>${escape(t.worksIntro)}</p></header><div class="filters" data-filters aria-label="${escape(t.filters)}">${['all',...Object.keys(t.categories)].map(category => `<button class="filter-button${category === 'all' ? ' is-active' : ''}" type="button" data-filter="${escape(category)}" aria-pressed="${category === 'all'}">${escape(category === 'all' ? t.all : t.categories[category])}</button>`).join('')}</div><p class="filter-status" data-filter-status aria-live="polite" aria-atomic="true" data-count-one="${escape(t.resultsOne)}" data-count-label="${escape(t.results)}">${projects.length} ${escape(t.results)}</p><div class="project-grid" data-project-grid>${cards(projects,ctx)}</div>`});
  page('about.html', {title:`${t.about} — Idoia Baztarrika`,description:site.profile[lang][0],active:'about',content:ctx=>`<section class="about-layout" aria-labelledby="about-title"><div class="about-intro"><p class="eyebrow">${escape(t.aboutMe)}</p><h1 id="about-title">Idoia Baztarrika</h1>${paragraphs(site.profile[lang])}<div class="hero__links"><a href="${ctx.page('contact.html')}">${escape(t.contact)}</a></div></div><div class="cv-stack">${site.cv.map(section=>`<section class="cv-section"><h2>${escape(section.title[lang])}</h2><ul class="cv-list">${section.items.map(item=>`<li><strong>${item.project?`<a href="${ctx.project(item.project)}">${escape(item.title[lang])}</a>`:escape(item.title[lang])}</strong><span>${escape(item.detail[lang])}</span></li>`).join('')}</ul></section>`).join('')}</div></section>`});
  page('contact.html', {title:`${t.contact} — Idoia Baztarrika`,description:t.contactText,active:'contact',content:()=>`<section class="contact-layout" aria-labelledby="contact-title"><header class="page-title"><h1 id="contact-title">${escape(t.contact)}</h1><p>${escape(t.contactText)}</p></header><section class="contact-panel" aria-labelledby="contact-details"><h2 id="contact-details">${escape(t.details)}</h2><dl class="contact-list"><div><dt>${escape(t.email)}</dt><dd><a href="mailto:${site.email}">${site.email}</a></dd></div><div><dt>${escape(t.phone)}</dt><dd><a href="tel:${site.phone.replace(/ /g,'')}">${escape(site.phone)}</a></dd></div><div><dt>${escape(t.location)}</dt><dd>${escape(site.location[lang])}</dd></div><div><dt>Instagram</dt><dd><a href="${site.instagram}" target="_blank" rel="noopener noreferrer">@bzt_design</a></dd></div><div><dt>LinkedIn</dt><dd><a href="${site.linkedin}" target="_blank" rel="noopener noreferrer">${escape(site.name)}</a></dd></div></dl></section></section>`});
  page('project.html', {title:`${t.choose} — Idoia Baztarrika`,description:t.worksIntro,active:'legacy',noindex:true,content:ctx=>`<header class="page-title"><h1 data-legacy-title data-not-found="${escape(t.notFound)}">${escape(t.choose)}</h1><p data-legacy-message data-not-found="${escape(t.notFoundText)}">${escape(t.worksIntro)}</p></header><div class="project-grid">${cards(projects,ctx)}</div>`});
  page('404.html', {title:`404 — ${t.pageNotFound}`,description:t.pageNotFoundText,active:'404',noindex:true,content:ctx=>`<header class="page-title"><p class="eyebrow">404</p><h1>${escape(t.pageNotFound)}</h1><p>${escape(t.pageNotFoundText)}</p><div class="hero__links"><a href="${ctx.page('index.html')}">${escape(t.home)}</a><a href="${ctx.page('works.html')}">${escape(t.works)}</a></div></header>`});
  for (const p of projects) {
    page(`projects/${p.slug}.html`, {title:`${projectTitle(p,lang)} — ${p.subtitle[lang]} — Idoia Baztarrika`,description:p.shortDescription[lang],active:'project',project:p,content:ctx=>projectContent(p,ctx)});
  }
}

generated.set('robots.txt', `User-agent: *\nAllow: /\nDisallow: /WEB_DESIGN/\nDisallow: /data/\nDisallow: /scripts/\nSitemap: ${site.url}/sitemap.xml\n`);
const indexable = [...generated.keys()].filter(file => file.endsWith('.html') && !['project.html','404.html'].includes(path.posix.basename(file)));
generated.set('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${indexable.map(file=>{
  const base = file.replace(/^es\//,'');
  return `<url><loc>${site.url}/${file}</loc>${languages.map(lang=>`<xhtml:link rel="alternate" hreflang="${lang}" href="${site.url}/${localizedPath(lang,base)}"/>`).join('')}</url>`;
}).join('\n')}</urlset>\n`);
// Branch-based Pages still uses _config.yml to exclude original design documents.
if (destination !== root) generated.set('.nojekyll', '');
for (const [file, content] of generated) {
  const output = path.join(destination,file);
  fs.mkdirSync(path.dirname(output),{recursive:true});
  fs.writeFileSync(output,content.replace(/[\t ]+$/gm, ''));
  publicFiles.add(file);
}
for (const file of publicFiles) {
  if (!fs.existsSync(path.join(root,file)) && !generated.has(file)) throw new Error(`Missing public file: ${file}`);
  if (destination !== root && !generated.has(file)) {
    fs.mkdirSync(path.dirname(path.join(destination,file)),{recursive:true});
    fs.copyFileSync(path.join(root,file),path.join(destination,file));
  }
}
if (destination === root) fs.writeFileSync(path.join(root,'data/public-files.json'),JSON.stringify([...publicFiles].sort(),null,2)+'\n');
if (destination === path.join(root, 'dist')) {
  // Remove stale generated files after successful output, without following links.
  function clean(directory) {
    for (const entry of fs.readdirSync(directory, {withFileTypes:true})) {
      const full = path.resolve(directory,entry.name);
      if (!full.startsWith(destination + path.sep) || entry.isSymbolicLink()) throw new Error(`Unsafe output entry: ${full}`);
      if (entry.isDirectory()) clean(full);
      else if (!publicFiles.has(path.relative(destination,full).split(path.sep).join('/'))) fs.unlinkSync(full);
    }
  }
  clean(destination);
}
console.log(`Built ${indexable.length} indexable pages (${projects.length} projects, EN/ES) in ${destination}.`);
