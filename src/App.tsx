import { lazy, startTransition, Suspense, useDeferredValue, useEffect, useMemo, useState } from "react";
import { AnimatePresence, m } from "motion/react";
import { AtlasBackground } from "./AtlasBackground";
import { ErrorBoundary } from "./ErrorBoundary";
import { RecentPosts } from "./RecentPosts";
import { SectionMarker } from "./SectionMarker";
import { Tavo } from "./Tavo";

// The CV and the creations lab are their own chunks: the home page no longer
// downloads them, and once the browser is idle they are fetched in advance so
// following a link to either still feels instant.
const loadCurriculum = () => import("./Curriculum");
const loadCreations = () => import("./Creations");
const Curriculum = lazy(loadCurriculum);
const Creations = lazy(loadCreations);
import {
  ArrowDown,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Contrast,
  ExternalLink,
  FileUser,
  FlaskConical,
  Github,
  Globe,
  Instagram,
  LayoutGrid,
  Library,
  Linkedin,
  Menu,
  Moon,
  Music2,
  Route,
  ScrollText,
  Search,
  Sun,
  Volume2,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  projects,
  projectTranslationsEn,
  categoryLabels,
  highlightPublications,
  portfolioCopy,
  type Category,
  type Language,
  type Project,
} from "./content";

const PROJECTS_PER_PAGE = 6;

const cutout = (name: string) => `/assets/rasgo/${name}.webp`;
const SECTION_LINKS = ["#manifesto", "#trabalhos", "#trajetoria"];
const AXIS_CUTOUTS = ["microscopio", "maquina-underwood", "mao-gramofone"];

// Which side of the torn page something belongs to.
const worldClass = (art: boolean) => (art ? "world-art framed" : "world-science");
const ART_CATEGORIES: Category[] = ["Literatura", "Audiovisual", "Jogos"];

// Pages of the portfolio roll sideways: the one leaving slides out the way the
// reader is heading, the one arriving comes in from the opposite edge.
const projectPageRoll = {
  enter: (direction: number) => ({ x: direction === 0 ? 0 : direction > 0 ? "100%" : "-100%", opacity: 0 }),
  settled: { x: 0, opacity: 1 },
  leave: (direction: number) => ({ x: direction === 0 ? 0 : direction > 0 ? "-100%" : "100%", opacity: 0 }),
};

function getInitialLanguage(): Language {
  const saved = localStorage.getItem("language");
  if (saved === "pt" || saved === "en") return saved;
  return navigator.language.toLowerCase().startsWith("pt") ? "pt" : "en";
}

function App() {
  const [currentPath, setCurrentPath] = useState(() => window.location.pathname.replace(/\/$/, ""));
  const [language, setLanguage] = useState<Language>(getInitialLanguage);

  useEffect(() => {
    const onLocationChange = () => {
      startTransition(() => setCurrentPath(window.location.pathname.replace(/\/$/, "")));
    };
    window.addEventListener("popstate", onLocationChange);
    const idle = window.requestIdleCallback ?? ((run: () => void) => window.setTimeout(run, 2000));
    idle(() => {
      void loadCurriculum();
      void loadCreations();
    });
    return () => window.removeEventListener("popstate", onLocationChange);
  }, []);

  useEffect(() => {
    document.documentElement.lang = language === "pt" ? "pt-BR" : "en";
    localStorage.setItem("language", language);
  }, [language]);

  const navigate = (path: string) => {
    window.history.pushState({}, "", path);
    // A transition keeps the current page on screen until the next one's
    // chunk is ready, instead of flashing an empty fallback.
    startTransition(() => setCurrentPath(path.replace(/\/$/, "")));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const Page = currentPath === "/curriculo" ? Curriculum : currentPath === "/criacoes" ? Creations : Portfolio;

  return (
    <>
      {/* WCAG 2.4.1: keyboard users can jump past the header straight to the page. */}
      <a
        className="skip-link"
        href="#conteudo"
        onClick={(event) => {
          event.preventDefault();
          const main = document.querySelector("main");
          main?.setAttribute("tabindex", "-1");
          main?.focus();
        }}
      >
        {language === "pt" ? "Pular para o conteúdo" : "Skip to content"}
      </a>
      <ErrorBoundary fallback={null} label="background">
        <AtlasBackground />
      </ErrorBoundary>
      <ErrorBoundary resetKey={currentPath} onRetry={() => window.location.reload()} label="page">
        <Suspense fallback={null}>
          <Page navigate={navigate} language={language} setLanguage={setLanguage} />
        </Suspense>
      </ErrorBoundary>
      <ErrorBoundary fallback={null} label="tavo">
        <Tavo language={language} navigate={navigate} />
      </ErrorBoundary>
    </>
  );
}

function Portfolio({
  navigate,
  language,
  setLanguage,
}: {
  navigate: (path: string) => void;
  language: Language;
  setLanguage: React.Dispatch<React.SetStateAction<Language>>;
}) {
  const [theme, setTheme] = useState<"dark" | "light">(() => (localStorage.getItem("theme") as "dark" | "light") || "light");
  const [contrast, setContrast] = useState(false);
  const [fontSize, setFontSize] = useState(() => {
    const storedStep = Number(localStorage.getItem("font-size-step"));
    return Number.isInteger(storedStep) ? Math.min(3, Math.max(0, storedStep)) : 0;
  });
  const [menu, setMenu] = useState(false);
  const [filter, setFilter] = useState<"Todos" | Category>("Todos");
  const [projectPage, setProjectPage] = useState(0);
  // Which way the pages roll: +1 forwards, -1 back, 0 when the list itself
  // changed under the reader and there is nothing to roll away from.
  const [projectDirection, setProjectDirection] = useState(0);
  const [projectSearch, setProjectSearch] = useState("");
  // The field echoes every keystroke at once; the grid catches up at low
  // priority, so typing never waits on cards re-rendering.
  const deferredSearch = useDeferredValue(projectSearch);
  const copy = portfolioCopy[language];
  const isPt = language === "pt";

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.classList.toggle("high-contrast", contrast);
    document.documentElement.style.setProperty("--font-scale", String(1 + fontSize * 0.1));
    localStorage.setItem("theme", theme);
    localStorage.setItem("font-size-step", String(fontSize));
  }, [theme, contrast, fontSize]);

  const visibleProjects = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return projects.filter((project) => {
      const matchesCategory = filter === "Todos" || project.category === filter;
      if (!matchesCategory) return false;
      if (!q) return true;

      const trans = language === "en" ? projectTranslationsEn[project.title] : undefined;
      const title = trans?.title || project.title;
      const desc = trans?.description || project.description;
      const cat = categoryLabels[language][project.category];
      const origCat = project.category;

      return (
        title.toLowerCase().includes(q) ||
        desc.toLowerCase().includes(q) ||
        project.title.toLowerCase().includes(q) ||
        project.description.toLowerCase().includes(q) ||
        project.year.toLowerCase().includes(q) ||
        cat.toLowerCase().includes(q) ||
        origCat.toLowerCase().includes(q)
      );
    });
  }, [filter, deferredSearch, language]);

  const projectPageCount = Math.max(1, Math.ceil(visibleProjects.length / PROJECTS_PER_PAGE));
  const currentProjectPage = Math.min(projectPage, projectPageCount - 1);
  const pagedProjects = visibleProjects.slice(
    currentProjectPage * PROJECTS_PER_PAGE,
    (currentProjectPage + 1) * PROJECTS_PER_PAGE,
  );

  // A new filter or search starts its results from the top, without rolling.
  useEffect(() => {
    setProjectPage(0);
    setProjectDirection(0);
  }, [filter, deferredSearch]);

  // The menu marks the last of its sections to pass a line a third of the way
  // down the screen; the hero comes before them all, so it marks none.
  const [activeHref, setActiveHref] = useState("");
  useEffect(() => {
    const sections = Array.from(document.querySelectorAll<HTMLElement>("main > section"));
    const observer = new IntersectionObserver(
      (entries) => {
        const here = entries.filter((entry) => entry.isIntersecting).at(-1)?.target as HTMLElement | undefined;
        if (!here) return;
        const passed = sections.slice(0, sections.indexOf(here) + 1);
        setActiveHref(passed.map(({ id }) => `#${id}`).filter((href) => SECTION_LINKS.includes(href)).at(-1) ?? "");
      },
      { rootMargin: "-35% 0px -65% 0px" },
    );
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);

  const turnProjectPage = (to: number) => {
    setProjectDirection(to > currentProjectPage ? 1 : -1);
    setProjectPage(to);
  };

  const navigation: Array<{ label: string; Icon: LucideIcon; href: string; isRoute?: boolean }> = [
    { label: copy.nav[0], Icon: ScrollText, href: "#manifesto" },
    { label: copy.nav[1], Icon: LayoutGrid, href: "#trabalhos" },
    { label: copy.nav[2], Icon: Route, href: "#trajetoria" },
    { label: copy.nav[3], Icon: FileUser, href: "/curriculo", isRoute: true },
    { label: copy.nav[4], Icon: FlaskConical, href: "/criacoes", isRoute: true },
  ];

  // Shown in the header on wide screens and inside the menu on phones.
  const preferences = (
    <>
      <button className="icon-button" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} aria-label={copy.header.theme}>
        {theme === "dark" ? <Sun /> : <Moon />}
      </button>
      <button className="icon-button" onClick={() => setContrast(!contrast)} aria-pressed={contrast} aria-label={copy.header.contrast}>
        <Contrast />
      </button>
      <button
        className="language-toggle"
        onClick={() => setLanguage(isPt ? "en" : "pt")}
        aria-label={copy.header.language}
        title={copy.header.language}
      >
        <span className={isPt ? "active" : ""}>PT</span>
        <span aria-hidden="true">/</span>
        <span className={!isPt ? "active" : ""}>EN</span>
      </button>
      <button
        className="icon-button text-size-button"
        onClick={() => setFontSize((current) => Math.max(0, current - 1))}
        disabled={fontSize === 0}
        aria-label={copy.header.decreaseText}
        title={copy.header.decreaseText}
      >
        -T
      </button>
      <button
        className="icon-button text-size-button"
        onClick={() => setFontSize((current) => Math.min(3, current + 1))}
        disabled={fontSize === 3}
        aria-label={copy.header.increaseText}
        title={copy.header.increaseText}
      >
        +T
      </button>
    </>
  );

  return (
    <div className="site-shell">
      <header className="site-header world-split">
        <div className="site-header-inner">
          <a className="brand" href="#top" aria-label={copy.header.brandAria} data-name="Gustavo Simas">
            Gustavo Simas
          </a>
          <div className="header-actions" role="group" aria-label={copy.header.preferencesAria}>
            {preferences}
            <button
              className="icon-button mobile-menu-button"
              onClick={() => setMenu(!menu)}
              aria-label={menu ? copy.header.closeMenu : copy.header.menu}
              aria-expanded={menu}
              aria-controls="mobile-nav"
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div>
          <nav className="desktop-nav" aria-label={copy.header.navAria}>
            {navigation.map(({ label, Icon, href, isRoute }) =>
              isRoute ? (
                <a
                  key={href}
                  href={href}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate(href);
                  }}
                >
                  <Icon size={17} />
                  {label}
                </a>
              ) : (
                <a key={href} href={href} aria-current={href === activeHref ? "location" : undefined}>
                  <Icon size={17} />
                  {label}
                </a>
              ),
            )}
          </nav>
          <AnimatePresence>
            {menu && (
              <m.nav id="mobile-nav" className="mobile-nav" aria-label={copy.header.navAria} initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
                {navigation.map(({ label, Icon, href, isRoute }) => (
                  <a
                    key={href}
                    href={href}
                    aria-current={href === activeHref ? "location" : undefined}
                    onClick={(e) => {
                      setMenu(false);
                      if (isRoute) {
                        e.preventDefault();
                        navigate(href);
                      }
                    }}
                  >
                    <Icon size={17} />
                    {label}
                    <ArrowUpRight size={14} />
                  </a>
                ))}
                <div className="header-actions" role="group" aria-label={copy.header.preferencesAria}>
                  {preferences}
                </div>
              </m.nav>
            )}
          </AnimatePresence>
        </div>
      </header>

      <main id="top">
        {/* HERO SECTION */}
        <section className="hero world-split">
          <h1>
            <span className="hero-line-art">{copy.hero.line1} </span>
            <span className="hero-line-science">{copy.hero.emphasis} </span>
            <span className="hero-line-strip">{copy.hero.line3}</span>
          </h1>
          <div className="hero-art">
            <div className="collage is-art" aria-hidden="true">
              <img className="cutout cut-notes" src={cutout("notas")} alt="" />
              <img className="cutout cut-ear" src={cutout("orelha")} alt="" />
              <img className="cutout cut-book" src={cutout("livro")} alt="" />
            </div>
            <p className="hero-lede">{copy.hero.lede}</p>
            <div className="hero-actions">
              <a className="button primary" href="#trabalhos">
                {copy.hero.explore}
              </a>
              <button className="button ghost" onClick={() => navigate("/curriculo")}>
                {copy.hero.cv}
              </button>
            </div>
          </div>
          <div className="hero-science" aria-hidden="true">
            <div className="collage is-science">
              <img className="cutout cut-chart" src={cutout("grafico")} alt="" />
              <img className="cutout cut-computer" src={cutout("computador")} alt="" />
            </div>
          </div>
          <div className="hero-eye cutout" aria-hidden="true">
            <img src={cutout("olho")} alt="" />
            <img src={cutout("olho")} alt="" />
          </div>
        </section>

        {/* MANIFESTO SECTION */}
        <section id="manifesto" className="manifesto section-wrap section-spacing">
          <SectionMarker label={copy.manifesto.label} />
          <div className="manifesto-grid">
            <blockquote>
              {copy.manifesto.before}<em>{copy.manifesto.emphasis}</em>.
            </blockquote>
            <div>
              <p>{copy.manifesto.first}</p>
              <p>{copy.manifesto.second}</p>
              <a href="#eixos" className="text-link">
                {copy.manifesto.link} <ArrowDown size={14} />
              </a>
            </div>
          </div>
        </section>

        {/* EIXOS SECTION */}
        <section id="eixos" className="section-wrap section-spacing">
          <div className="section-heading">
            <div>
              <SectionMarker label={copy.axes.label} />
              <h2>
                {copy.axes.title1}
                <br />
                <em>{copy.axes.title2}</em>
              </h2>
            </div>
            <p>{copy.axes.subtitle}</p>
          </div>
          <div className="axis-grid" onPointerMove={followLight}>
            {copy.axes.cards.map((card, index) => (
              <AxisCard key={card.title} image={AXIS_CUTOUTS[index]} art={index === 2} {...card} />
            ))}
          </div>
        </section>

        {/* PORTFOLIO / TRABALHOS */}
        <section id="trabalhos" className="works-section section-spacing">
          <div className="section-wrap">
            <div className="section-heading">
              <div>
                <h2>
                  {copy.portfolio.title1}{" "}
                  <em>{copy.portfolio.title2}</em>
                </h2>
              </div>
              <p>{copy.portfolio.subtitle}</p>
            </div>
            <div className="portfolio-controls">
              <div className="filters" role="group" aria-label={copy.portfolio.filterAria}>
                {(["Todos", "Pesquisa", "Tecnologia", "Literatura", "Audiovisual", "Jogos"] as const).map((item) => (
                  <button key={item} className={filter === item ? "active" : ""} onClick={() => setFilter(item)}>
                    {categoryLabels[language][item]}
                  </button>
                ))}
              </div>
              <div className="project-search-box">
                <Search size={14} />
                <input
                  type="text"
                  placeholder={copy.portfolio.searchPlaceholder}
                  aria-label={copy.portfolio.searchAria}
                  value={projectSearch}
                  onChange={(e) => setProjectSearch(e.target.value)}
                />
                {projectSearch && (
                  <button
                    className="project-search-clear"
                    onClick={() => setProjectSearch("")}
                    aria-label={isPt ? "Limpar busca" : "Clear search"}
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
            </div>
            <div className="project-viewport">
              <AnimatePresence initial={false} mode="popLayout" custom={projectDirection}>
                <m.div
                  key={currentProjectPage}
                  className="project-grid"
                  custom={projectDirection}
                  variants={projectPageRoll}
                  initial="enter"
                  animate="settled"
                  exit="leave"
                  transition={{ duration: 0.45, ease: [0.25, 0.1, 0.25, 1] }}
                >
                  {pagedProjects.map((project) => (
                    <ProjectCard key={project.title} project={project} language={language} />
                  ))}
                </m.div>
              </AnimatePresence>
            </div>
            {visibleProjects.length === 0 && (
              <div className="portfolio-empty-state">
                <p>{copy.portfolio.noResults}</p>
                <button
                  type="button"
                  className="button ghost"
                  onClick={() => {
                    setFilter("Todos");
                    setProjectSearch("");
                  }}
                >
                  {isPt ? "Limpar filtros e busca" : "Clear filters and search"}
                </button>
              </div>
            )}
            {projectPageCount > 1 ? (
              <nav className="poem-pager" aria-label={copy.portfolio.pagerAria}>
                <button
                  type="button"
                  onClick={() => turnProjectPage(currentProjectPage - 1)}
                  disabled={currentProjectPage === 0}
                >
                  <ChevronLeft size={14} aria-hidden="true" />
                  {copy.portfolio.previous}
                </button>
                <span aria-live="polite">
                  {copy.portfolio.page} {currentProjectPage + 1} {copy.portfolio.pageOf} {projectPageCount}
                </span>
                <button
                  type="button"
                  onClick={() => turnProjectPage(currentProjectPage + 1)}
                  disabled={currentProjectPage >= projectPageCount - 1}
                >
                  {copy.portfolio.next}
                  <ChevronRight size={14} aria-hidden="true" />
                </button>
              </nav>
            ) : null}
          </div>
        </section>

        <RecentPosts language={language} />

        {/* MÚSICA & ÁUDIO SECTION */}
        <section id="musica" className="section-wrap section-spacing">
          <div className="sound-card world-art framed">
            <div className="sound-wave" aria-hidden="true">
              {Array.from({ length: 54 }, (_, i) => (
                <span key={i} style={{ height: `${18 + ((i * 37) % 88)}%` }} />
              ))}
            </div>
            <div className="sound-content">
              <span className="eyebrow">
                <Volume2 size={14} /> {copy.audio.kicker}
              </span>
              <h2>
                {copy.audio.title1}
                <br />
                {copy.audio.title2}
                <br />
                <em>{copy.audio.title3}</em>
              </h2>
              <p>{copy.audio.description}</p>
              <div className="sound-links">
                <a className="button primary" href="https://open.spotify.com/artist/6WjZVnEMXM9OzuqDhdrvUz" target="_blank" rel="noreferrer">
                  {copy.audio.spotify} <ArrowUpRight size={15} />
                </a>
                <a className="button ghost" href="https://instagram.com/brasil.wav" target="_blank" rel="noreferrer">
                  {copy.audio.berim} <ArrowUpRight size={15} />
                </a>
              </div>
            </div>
            <div className="album-stack" aria-label={copy.audio.projectsAria}>
              <div className="album-card image" title="Rancho de Amor à Ilha">
                <img src="/assets/ranchodoamor.jpg" alt={copy.audio.ranchAlt} loading="lazy" decoding="async" />
                <span className="album-tag-overlay">Rancho de Amor à Ilha</span>
              </div>
              <div className="album-card image-berim" title="Berimbrasil">
                <img src="/assets/berimbrasil.jpg" alt={copy.audio.berimAlt} loading="lazy" decoding="async" />
                <span className="album-tag-overlay">Berimbrasil</span>
              </div>
              <div className="album-card violet">
                <small>{copy.audio.production}</small>
                <strong>GS</strong>
                <span>Gustavo Simas</span>
              </div>
            </div>
          </div>
        </section>

        {/* TRAJETÓRIA */}
        <section id="trajetoria" className="section-wrap section-spacing">
          <div className="section-heading">
            <div>
              <SectionMarker label={copy.trajectory.label} />
              <h2>
                {copy.trajectory.title1}
                <br />
                <em>{copy.trajectory.title2}</em>
              </h2>
            </div>
            <p>{copy.trajectory.subtitle}</p>
          </div>
          <div className="trajectory-grid">
            <aside className="portrait-panel">
              <div className="portrait-frame">
                <img src="/assets/fotoperf.jpeg" alt={copy.trajectory.portraitAlt} loading="lazy" decoding="async" />
                <div className="portrait-caption">
                  <span>Gustavo Simas</span>
                  <span>{copy.trajectory.location}</span>
                </div>
              </div>
              <div className="credentials">
                {copy.trajectory.badges.map((badge) => <span key={badge}>{badge}</span>)}
              </div>
            </aside>
            <div className="timeline">
              {copy.trajectory.timeline.map((item) => (
                <Timeline key={`${item.year}-${item.title}`} year={item.year} title={item.title} text={item.text} />
              ))}
            </div>
          </div>
        </section>

        {/* PESQUISA E PUBLICAÇÃO (CONHECER EM RELAÇÃO) */}
        <section id="publicacoes" className="research-section world-science section-spacing">
          <div className="section-wrap research-grid">
            <div className="research-intro">
              <SectionMarker label={copy.research.label} />
              <h2>
                {copy.research.title1}
                <br />
                <em>{copy.research.title2}</em>
              </h2>
              <p>{copy.research.description}</p>
              <div className="research-links">
                <a className="text-link" href="https://orcid.org/0000-0003-3485-7910" target="_blank" rel="noreferrer">
                  {copy.research.orcid} <ArrowUpRight size={14} />
                </a>
                <a className="text-link" href="http://lattes.cnpq.br/3423329196677574" target="_blank" rel="noreferrer">
                  {copy.research.lattes} <ArrowUpRight size={14} />
                </a>
              </div>
            </div>
            <ol className="publication-list">
              {highlightPublications.map((item, i) => {
                const title = isPt ? item.title : item.titleEn;
                const source = isPt ? item.source : item.sourceEn;
                return (
                <li key={item.link}>
                  <a
                    href={item.link}
                    target="_blank"
                    rel="noreferrer"
                    className="publication-item-link"
                    title={`${copy.research.open}: ${title}`}
                  >
                    <span>{String(i + 1).padStart(2, "0")}</span>
                    <div>
                      <p>{title}</p>
                      <small className="pub-meta">
                        {source} · {item.year}
                      </small>
                    </div>
                    <ArrowUpRight size={16} />
                  </a>
                </li>
                );
              })}
            </ol>
          </div>
        </section>

        {/* CAPACIDADES */}
        <section className="section-wrap section-spacing">
          <div className="section-heading compact">
            <div>
              <SectionMarker label={copy.capabilities.label} />
              <h2>
                {copy.capabilities.title1}
                <br />
                <em>{copy.capabilities.title2}</em>
              </h2>
            </div>
          </div>
          <div className="capability-grid" onPointerMove={followLight}>
            {copy.capabilities.cards.map((card, index) => (
              <Capability
                key={card.title}
                art={index === 2}
                title={card.title}
                items={card.items}
              />
            ))}
          </div>
        </section>

        {/* CONTATO */}
        <section id="contato" className="contact-section world-split">
          <div className="contact-art">
            <span className="contact-kicker">{copy.contact.kicker}</span>
            <h2>
              {copy.contact.title1}
              <br />
              <em>{copy.contact.title2}</em>
              <br />
              {copy.contact.title3}
            </h2>
          </div>
          <div className="contact-science">
            <a className="contact-email" href="mailto:contato@gustavosimas.com">
              contato@gustavosimas.com <ArrowUpRight />
            </a>
            <div>
              <p>{copy.contact.description}</p>
              <div className="social-links">
                <a href="https://www.linkedin.com/in/simasgs/" target="_blank" rel="noreferrer">
                  <Linkedin /> LinkedIn
                </a>
                <a href="http://lattes.cnpq.br/3423329196677574" target="_blank" rel="noreferrer">
                  <Library /> Lattes
                </a>
                <a href="https://orcid.org/0000-0003-3485-7910" target="_blank" rel="noreferrer">
                  <Globe /> ORCID
                </a>
                <a href="https://github.com/GSimas" target="_blank" rel="noreferrer">
                  <Github /> GitHub
                </a>
                <a href="https://instagram.com/tudoemsimas" target="_blank" rel="noreferrer">
                  <Instagram /> Instagram
                </a>
                <a href="https://open.spotify.com/artist/6WjZVnEMXM9OzuqDhdrvUz" target="_blank" rel="noreferrer">
                  <Music2 /> Spotify
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer section-wrap">
        <a className="brand" href="#top">
          Gustavo Simas
        </a>
        <p>{copy.footer.text}</p>
      </footer>
    </div>
  );
}

/** Puts the hover light of the card under the pointer (see --light in styles.css). */
function followLight(event: React.PointerEvent) {
  const card = (event.target as Element).closest<HTMLElement>(".axis-card, .capability-card");
  const face = card?.querySelector(".axis-body") ?? card;
  if (!card || !face) return;
  const box = face.getBoundingClientRect();
  card.style.setProperty("--mx", `${event.clientX - box.left}px`);
  card.style.setProperty("--my", `${event.clientY - box.top}px`);
}

function AxisCard({
  image,
  art,
  title,
  description,
  tags,
}: {
  image: string;
  art: boolean;
  title: string;
  description: string;
  tags: readonly string[];
}) {
  return (
    <article className="axis-card">
      <img className="cutout" src={cutout(image)} alt="" loading="lazy" decoding="async" />
      <div className={`axis-body ${worldClass(art)}`}>
        <h3>{title}</h3>
        <p>{description}</p>
        <div className="tag-list">
          {tags.map((tag) => (
            <span key={tag}>{tag}</span>
          ))}
        </div>
      </div>
    </article>
  );
}

function ProjectCard({ project, language }: { project: Project; language: Language }) {
  const translation = language === "en" ? projectTranslationsEn[project.title] : undefined;
  const title = translation?.title ?? project.title;
  const description = translation?.description ?? project.description;
  const category = categoryLabels[language][project.category];

  return (
    <m.a
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3, ease: [0.25, 0.1, 0.25, 1] }}
      className={`project-card ${worldClass(project.art ?? ART_CATEGORIES.includes(project.category))}`}
      href={project.href}
      target="_blank"
      rel="noreferrer"
    >
      <div className={`project-visual visual-${project.visual}`}>
        {project.image ? (
          <img src={project.image} alt={language === "pt" ? `Capa de ${title}` : `Cover of ${title}`} loading="lazy" decoding="async" />
        ) : (
          <>
            <span>{category}</span>
            <strong>{title}</strong>
          </>
        )}
        <ExternalLink className="project-arrow" />
      </div>
      <div className="project-body">
        <h3>{title}</h3>
        <p>{description}</p>
        <p className="project-meta">
          {category}, {project.year.toLowerCase()}
        </p>
      </div>
    </m.a>
  );
}

function Timeline({ year, title, text }: { year: string; title: string; text: string }) {
  return (
    <article>
      <span className="timeline-year">{year}</span>
      <div>
        <h3>{title}</h3>
        <p>{text}</p>
      </div>
    </article>
  );
}

function Capability({ art, title, items }: { art: boolean; title: string; items: readonly string[] }) {
  return (
    <article className={`capability-card ${worldClass(art)}`}>
      <h3>{title}</h3>
      <ul>
        {items.map((item) => (
          <li key={item}>
            <span>↳</span>
            {item}
          </li>
        ))}
      </ul>
    </article>
  );
}

export default App;
