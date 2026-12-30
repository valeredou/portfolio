// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { startMenuScroll } from "@/components/scene/menuScroll";

let controller: AbortController;
let link: HTMLAnchorElement;
let inner: HTMLElement;

beforeEach(() => {
  vi.useFakeTimers();
  controller = new AbortController();
  history.replaceState(null, "", "/fr");
  document.body.innerHTML =
    '<a href="/fr#contact">Contact</a><main><section id="contact"></section></main>';
  link = document.querySelector("a") as HTMLAnchorElement;
  inner = document.querySelector("main") as HTMLElement;
  const section = document.getElementById("contact") as HTMLElement;
  // jsdom n'a pas de mise en page. Seules les coordonnées sont simulées.
  vi.stubGlobal("scrollY", 0);
  vi.stubGlobal("scrollTo", ({ top }: ScrollToOptions) => {
    window.scrollY = top ?? 0;
  });
  section.scrollIntoView = () => {
    window.scrollY = 1200;
  };
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  startMenuScroll(document.body, inner, controller.signal);
});

afterEach(() => {
  controller.abort();
  vi.useRealTimers();
  document.body.replaceChildren();
  delete document.body.dataset.on;
});

test("le menu défile progressivement et attend la fin de la transformation 3D", () => {
  document.body.dataset.on = "true";
  inner.style.transform = "scale(0.5)";
  link.click();
  expect(document.body.dataset.on).toBe("true");
  expect(inner.style.transform).toBe("scale(0.5)");
  vi.advanceTimersByTime(400);
  expect(scrollY).toBeGreaterThan(0);
  expect(scrollY).toBeLessThan(1200);
  vi.advanceTimersByTime(1200);
  expect(scrollY).toBe(1200);
  expect(location.hash).toBe("");
  inner.style.transform = "";
  vi.advanceTimersToNextFrame();
  expect(location.hash).toBe("#contact");
});

test.each(["wheel", "touchstart", "pointerdown", "popstate"])("%s interrompt le trajet", (type) => {
  link.click();
  vi.advanceTimersByTime(300);
  const position = scrollY;
  expect(position).toBeGreaterThan(0);
  window.dispatchEvent(new Event(type));
  vi.advanceTimersByTime(2000);
  expect(scrollY).toBe(position);
  expect(location.hash).toBe("");
});

test("une touche termine le trajet", () => {
  link.click();
  vi.advanceTimersByTime(100);
  window.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab" }));
  vi.advanceTimersToNextFrame();
  expect(scrollY).toBe(1200);
  expect(location.hash).toBe("#contact");
});

test("le mouvement réduit mène à la rubrique dès la première image", () => {
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  link.click();
  vi.advanceTimersToNextFrame();
  expect(scrollY).toBe(1200);
  expect(location.hash).toBe("#contact");
});

test("démonter la scène annule le défilement en cours", () => {
  link.click();
  controller.abort();
  vi.advanceTimersByTime(2000);
  expect(scrollY).toBe(0);
  expect(location.hash).toBe("");
});
