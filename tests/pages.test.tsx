// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import ProjectPage, {
  generateStaticParams,
  generateMetadata as projectMetadata,
} from "@/app/[lang]/[section]/[slug]/page";
import HomePage, { generateMetadata } from "@/app/[lang]/page";
import { contents, projectPath, slugs } from "@/content";

vi.mock("next/navigation", () => ({ usePathname: () => location.pathname }));
// Next fournit les dimensions à l'import de l'image, Vite fournit seulement une URL.
vi.mock("@/content/e-survey.jpg", () => ({
  default: { src: "/e-survey.jpg", width: 800, height: 600 },
}));

afterEach(() => {
  cleanup();
  document.body.replaceChildren();
});

test("les quatre projets sont publiés dans les deux langues", () => {
  const projects = ["mobility-business", "stamina", "reconomia", "e-survey"];
  expect([...slugs].sort()).toEqual(projects.sort());
  expect(generateStaticParams()).toHaveLength(projects.length * 2);
});

function readHtml(html: string) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  document.body.replaceChildren(...doc.body.childNodes);
  return document;
}

describe.each([
  {
    lang: "fr",
    other: "en",
    section: "projets",
    translated: "projects",
    by: "par",
    job: "Développeur front-end freelance.",
  },
  {
    lang: "en",
    other: "fr",
    section: "projects",
    translated: "projets",
    by: "by",
    job: "Freelance front-end developer.",
  },
] as const)("/$lang", ({ lang, other, section, translated, by, job }) => {
  const content = contents[lang];
  const params = Promise.resolve({ lang });

  beforeEach(() => {
    history.replaceState(null, "", `/${lang}`);
  });

  test("l'accueil contient le texte et les liens avant hydratation", async () => {
    const html = renderToStaticMarkup(await HomePage({ params }));
    const doc = readHtml(html);
    for (const modal of doc.querySelectorAll("dialog")) modal.remove();
    const page = within(doc.body);
    expect((await generateMetadata({ params })).title).toBe(content.title);
    expect(page.getByRole("heading", { level: 1 }).textContent).toBe("Valère Douillé");
    const text = doc.body.textContent;
    expect(text).toContain(job);
    for (const step of content.path)
      for (const value of Object.values(step)) expect(text).toContain(value);
    for (const value of Object.values(content.contact)) expect(text).toContain(value);
    for (const slug of slugs) {
      const link = doc.querySelector(`a[href="/${lang}/${section}/${slug}"]`);
      expect(link?.textContent).toContain(content.projects[slug].name);
      expect(link?.textContent).toContain(content.projects[slug].teaser);
    }
    // Dans la dernière goutte de la scène, puis dans la rubrique Contact.
    const cvLinks = page.getAllByRole("link", { name: content.cv.label });
    expect(cvLinks.map((link) => link.getAttribute("href"))).toEqual([
      content.cv.href,
      content.cv.href,
    ]);
    expect(doc.querySelector("[data-part=links] li:last-child a")).toBe(cvLinks[0]);
    expect(doc.querySelectorAll('section a[href="mailto:contact@valeredouille.com"]')).toHaveLength(
      2,
    );
    expect(text).toContain(`MacBook Pro PROLED XDR ${by} Ranguel`);
    expect(text).toContain(`iPhone 12 Pro ${by} DatSketch`);
    expect(doc.querySelectorAll('a[href^="https://sketchfab.com/3d-models/"]')).toHaveLength(2);
    expect(page.getByRole("link", { name: "CC BY 4.0" }).getAttribute("href")).toBe(
      "https://creativecommons.org/licenses/by/4.0/",
    );
  });

  test("chaque entrée du menu vise une rubrique existante", async () => {
    const doc = readHtml(renderToStaticMarkup(await HomePage({ params })));
    const nav = within(within(doc.body).getByRole("navigation"));
    for (const { id, title } of Object.values(content.sections)) {
      expect(nav.getByRole("link", { name: title }).getAttribute("href")).toBe(`/${lang}#${id}`);
      expect(doc.getElementById(id)?.querySelector("h2")?.textContent).toBe(title);
    }
    expect(doc.querySelector("nav a[hreflang]")?.getAttribute("href")).toBe(`/${other}`);
  });

  test.each(slugs)("page statique et traduction de %s", async (slug) => {
    const props = { params: Promise.resolve({ lang, slug }) };
    expect(generateStaticParams()).toContainEqual({ lang, section, slug });
    expect(projectPath(lang, slug)).toBe(`/${lang}/${section}/${slug}`);
    const project = content.projects[slug];
    expect(await projectMetadata(props)).toMatchObject({
      title: `${project.name}, Valère Douillé`,
      description: project.summary,
    });
    const { container } = render(await ProjectPage(props));
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(project.name);
    const text = screen.getByRole("main").textContent;
    for (const value of [project.context, project.summary, project.role, ...project.work])
      expect(text).toContain(value);
    expect(container.querySelector("nav a[hreflang]")?.getAttribute("href")).toBe(
      `/${other}/${translated}/${slug}`,
    );
    for (const { id, title } of Object.values(content.sections)) {
      expect(screen.getByRole("link", { name: title }).getAttribute("href")).toBe(`/${lang}#${id}`);
    }
  });

  function simulateBrowserWithoutWebGL() {
    vi.stubGlobal("matchMedia", () => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  }

  test.each(["ctrlKey", "metaKey", "shiftKey", "altKey"])(
    "un clic avec %s laisse le navigateur ouvrir le projet",
    async (key) => {
      simulateBrowserWithoutWebGL();
      render(await HomePage({ params }));
      const tile = screen.getByRole("link", { name: /^Stamina/ });
      const event = new MouseEvent("click", { bubbles: true, cancelable: true, [key]: true });
      // Intercepter la navigation native après le gestionnaire React.
      let intercepted = true;
      document.addEventListener(
        "click",
        (e) => {
          intercepted = e.defaultPrevented;
          e.preventDefault();
        },
        { once: true },
      );
      tile.dispatchEvent(event);
      expect(intercepted).toBe(false);
      expect(location.pathname).toBe(`/${lang}`);
    },
  );

  test("ouvrir un projet synchronise l'adresse, le titre et le contenu du dialogue", async () => {
    simulateBrowserWithoutWebGL();
    const user = userEvent.setup();
    const home = await HomePage({ params });
    document.title = content.title;
    const { rerender, container } = render(home);
    // jsdom ne gère pas les méthodes natives de dialog. Playwright vérifie le focus et Échap.
    for (const dialog of container.querySelectorAll("dialog")) {
      dialog.showModal = () => {
        dialog.open = true;
      };
      dialog.close = () => {
        dialog.open = false;
      };
    }
    await user.click(screen.getByRole("link", { name: /^Stamina/ }));
    expect(location.pathname).toBe(`/${lang}/${section}/stamina`);
    // Next réaffiche les composants clients après pushState.
    rerender(await HomePage({ params }));
    const dialog = screen.getByRole("dialog", { name: "Stamina" });
    expect(document.title).toBe("Stamina, Valère Douillé");
    for (const item of content.projects.stamina.work) expect(dialog.textContent).toContain(item);
    history.back();
    await new Promise((resolve) => window.addEventListener("popstate", resolve, { once: true }));
    rerender(await HomePage({ params }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.title).toBe(content.title);
  });
});
