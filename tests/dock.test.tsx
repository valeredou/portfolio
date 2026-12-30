// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { Vector3 } from "three";
import { afterEach, expect, test, vi } from "vitest";
import { startGlass } from "@/components/glass/startGlass";
import { createDock } from "@/components/scene/drops/dock";
import { Links } from "@/components/scene/drops/Links";

afterEach(cleanup);

const links = ["GitHub", "LinkedIn", "E-mail", "Parcours"].map((label) => ({
  label,
  href: `#${label}`,
}));

test.each([390, 1280])(
  "à %i px, les gouttes restent accessibles et rejoignent les cases fixes",
  (width) => {
    const { container } = render(<Links links={links} />);
    const root = container.querySelector<HTMLElement>("[data-part=links]");
    if (!root) throw new Error("barre absente");
    const dock = createDock(root, width < 600);
    const buttons = Array.from(root.querySelectorAll("a"));
    expect(buttons.map((link) => link.textContent)).toEqual(links.map((link) => link.label));
    const home = links.map((_, i) => new Vector3(80 + i * 60, 160 + i * 40, 12));
    dock.move(home, 0, 0, 0, width);
    expect(root.dataset.ready).toBe("false");
    for (const travel of [0, 0.3, 0.6, 0.8, 1]) {
      dock.move(home, 1, 1, travel, width);
      expect(root.dataset.ready).toBe("true");
      for (const button of buttons) {
        expect(Number.parseFloat(button.style.width)).toBeGreaterThanOrEqual(44);
        expect(Number.parseFloat(button.style.height)).toBeGreaterThanOrEqual(44);
      }
    }
    expect(root.dataset.docked).toBe("true");
    const positions = () => buttons.map((button) => button.style.transform);
    const end = positions();
    expect(new Set(end).size).toBe(4);
    dock.settle();
    expect(positions()).toEqual(end);
    dock.move(home, 0, 1, 0, width);
    expect(root.dataset.docked).toBe("false");
    expect(positions()).not.toEqual(end);
  },
);

test.each(["SwiftShader", "llvmpipe", "Microsoft Basic Render Driver"])(
  "pas de shader de verre avec %s",
  async (renderer) => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    const canvas = document.createElement("canvas");
    const parent = document.createElement("div");
    parent.append(canvas);
    const getParameter = vi.fn(() => renderer);
    const context = { getExtension: () => null, getParameter, RENDERER: 0x1f01 };
    vi.spyOn(canvas, "getContext").mockReturnValue(context as unknown as WebGL2RenderingContext);
    await startGlass(canvas, new AbortController().signal);
    expect(getParameter).toHaveBeenCalledWith(context.RENDERER);
    expect(parent.hasAttribute("data-glass")).toBe(false);
  },
);
