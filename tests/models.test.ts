import { expect, test, vi } from "vitest";
import { currentDevice, downloadModel } from "@/components/scene/models";

test.each([true, false])("le choix du modèle suit la largeur mobile (%s)", (mobile) => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query === "(max-width: 599px)" && mobile,
  }));
  expect(currentDevice()).toBe(mobile ? "phone" : "mac");
});

test("le préchargement et la scène partagent le même téléchargement", async () => {
  const fetchModel = vi.fn(async () => new Response(new Uint8Array([1, 2, 3])));
  vi.stubGlobal("fetch", fetchModel);
  const first = downloadModel("mac");
  const second = downloadModel("mac");
  expect(await first).toBe(await second);
  expect(fetchModel).toHaveBeenCalledExactlyOnceWith("/models/macbook.glb");
});

test("un modèle absent remonte le chemin et le statut HTTP", async () => {
  vi.stubGlobal("fetch", async () => new Response(null, { status: 404 }));
  await expect(downloadModel("phone")).rejects.toThrow("/models/iphone.glb : 404");
});
