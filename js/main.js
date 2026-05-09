const DATA_URL = "data/projects.json";

const categoryLabels = {
  all: "All works",
  "Product Design": "Product Design",
  "Graphic Design": "Graphic Design",
  Packaging: "Packaging"
};

const featuredOrder = ["dilin", "dessau", "zizi", "tiles"];

document.addEventListener("DOMContentLoaded", () => {
  markActiveNavigation();
  initMenuToggle();
  renderPage();
});

async function getProjects() {
  const response = await fetch(DATA_URL);
  if (!response.ok) {
    throw new Error(`Could not load ${DATA_URL}`);
  }
  return response.json();
}

async function renderPage() {
  const body = document.body;

  try {
    const projects = await getProjects();

    if (body.dataset.page === "home") {
      renderHome(projects);
    }

    if (body.dataset.page === "works") {
      initWorks(projects);
    }

    if (body.dataset.page === "project") {
      renderProject(projects);
    }
  } catch (error) {
    const target = document.querySelector("[data-project-grid], [data-project-detail], [data-featured-grid]");
    if (target) {
      target.innerHTML = `<p class="notice">Project data could not be loaded. Please view the site through a local or GitHub Pages server.</p>`;
    }
    console.error(error);
  }
}

function markActiveNavigation() {
  const current = location.pathname.split("/").pop() || "index.html";
  document.querySelectorAll("[data-nav]").forEach((link) => {
    const href = link.getAttribute("href");
    if (href === current || (current === "" && href === "index.html") || (current === "project.html" && href === "works.html")) {
      link.setAttribute("aria-current", "page");
    }
  });
}

function initMenuToggle() {
  const toggle = document.querySelector("[data-menu-toggle]");
  const nav = document.querySelector("[data-site-nav]");
  if (!toggle || !nav) return;

  toggle.addEventListener("click", () => {
    const expanded = toggle.getAttribute("aria-expanded") === "true";
    toggle.setAttribute("aria-expanded", String(!expanded));
    nav.classList.toggle("is-open", !expanded);
  });
}

function renderHome(projects) {
  const grid = document.querySelector("[data-featured-grid]");
  if (!grid) return;

  const selected = featuredOrder
    .map((slug) => projects.find((project) => project.slug === slug))
    .filter(Boolean);
  grid.innerHTML = selected.map((project, index) => projectCard(project, index === 0 ? "project-card--large" : "")).join("");
}

function initWorks(projects) {
  const grid = document.querySelector("[data-project-grid]");
  const filters = document.querySelectorAll("[data-filter]");
  if (!grid) return;

  const params = new URLSearchParams(location.search);
  let active = params.get("category") || "all";

  const render = () => {
    const visible = active === "all" ? projects : projects.filter((project) => project.category === active);
    grid.innerHTML = visible.map((project) => projectCard(project)).join("");

    filters.forEach((button) => {
      const isActive = button.dataset.filter === active;
      button.classList.toggle("is-active", isActive);
      button.setAttribute("aria-pressed", String(isActive));
    });
  };

  filters.forEach((button) => {
    button.addEventListener("click", () => {
      active = button.dataset.filter;
      const nextUrl = active === "all" ? "works.html" : `works.html?category=${encodeURIComponent(active)}`;
      history.replaceState(null, "", nextUrl);
      render();
    });
  });

  render();
}

function renderProject(projects) {
  const detail = document.querySelector("[data-project-detail]");
  if (!detail) return;

  const params = new URLSearchParams(location.search);
  const slug = params.get("slug") || projects[0].slug;
  const project = projects.find((item) => item.slug === slug);

  if (!project) {
    detail.innerHTML = `<p class="notice">Project not found. <a href="works.html">Return to works</a>.</p>`;
    return;
  }

  document.title = `${project.title} - Idoia Baztarrika`;

  detail.innerHTML = `
    <article class="project-detail">
      <nav class="breadcrumb" aria-label="Project breadcrumb">
        <a href="works.html">Works</a>
        <span>${project.category}</span>
      </nav>

      <header class="project-hero">
        <div class="project-hero__text">
          <p class="eyebrow">${project.category}</p>
          <h1>${project.title}</h1>
          <p class="project-subtitle">${project.subtitle}</p>
        </div>
        <figure class="project-hero__image">
          <img src="${project.cover}" alt="${project.title} cover image">
        </figure>
      </header>

      <section class="project-description section-grid" aria-label="Project description">
        <p>${project.description}</p>
        <dl class="meta-list">
          <div><dt>Year</dt><dd>${project.year}</dd></div>
          <div><dt>Category</dt><dd>${project.category}</dd></div>
        </dl>
      </section>

      ${project.video ? projectVideo(project) : ""}
      ${project.imageSections ? sectionedGallery(project) : standardGallery(project.galleryRows || project.gallery, project.title)}
    </article>
  `;

  initProjectSections();
}

function projectCard(project, extraClass = "") {
  return `
    <a class="project-card ${extraClass}" href="project.html?slug=${encodeURIComponent(project.slug)}" aria-label="Open ${project.title}">
      <figure class="project-card__image">
        <img src="${project.cover}" alt="${project.title} cover image" loading="lazy">
      </figure>
      <div class="project-card__body">
        <h2>${project.title}</h2>
        <p>${project.category}</p>
      </div>
    </a>
  `;
}

function standardGallery(rows, title) {
  const galleryRows = normalizeGalleryRows(rows);
  let imageIndex = 0;

  return `
    <section class="gallery" aria-label="${title} image gallery">
      ${galleryRows.map((row) => `
        <div class="gallery__row" style="--gallery-columns: ${row.length}">
          ${row.map((image) => {
            imageIndex += 1;
            return `
              <figure class="gallery__item">
                <img src="${image}" alt="${title} project image ${imageIndex}" loading="lazy">
              </figure>
            `;
          }).join("")}
        </div>
      `).join("")}
    </section>
  `;
}

function normalizeGalleryRows(items = []) {
  return items.map((item) => (Array.isArray(item) ? item : [item]));
}

function projectVideo(project) {
  return `
    <section class="project-video" aria-label="${project.title} video">
      <video controls playsinline preload="metadata">
        <source src="${project.video.src}" type="${project.video.type}">
      </video>
    </section>
  `;
}

function sectionedGallery(project) {
  return `
    <section class="project-views" aria-label="${project.title} visual sections">
      <div class="section-tabs" role="tablist" aria-label="${project.title} image groups">
        ${project.imageSections.map((section, index) => `
          <button class="filter-button ${index === 0 ? "is-active" : ""}" type="button" role="tab" aria-selected="${index === 0}" data-section-tab="${section.label}">
            ${section.label}
          </button>
        `).join("")}
      </div>
      ${project.imageSections.map((section, index) => `
        <div class="section-gallery ${index === 0 ? "is-active" : ""}" data-section-panel="${section.label}">
          ${standardGallery(section.rows || section.images, `${project.title} ${section.label}`)}
        </div>
      `).join("")}
    </section>
  `;
}

function initProjectSections() {
  const tabs = document.querySelectorAll("[data-section-tab]");
  const panels = document.querySelectorAll("[data-section-panel]");
  if (!tabs.length || !panels.length) return;

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const active = tab.dataset.sectionTab;

      tabs.forEach((item) => {
        const isActive = item.dataset.sectionTab === active;
        item.classList.toggle("is-active", isActive);
        item.setAttribute("aria-selected", String(isActive));
      });

      panels.forEach((panel) => {
        panel.classList.toggle("is-active", panel.dataset.sectionPanel === active);
      });
    });
  });
}
