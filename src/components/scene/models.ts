// Sans Three.js : la page télécharge le modèle en même temps que la scène, et non après.

export type DeviceKind = "mac" | "phone";

const urls: Record<DeviceKind, string> = {
  mac: "/models/macbook.glb",
  phone: "/models/iphone.glb",
};

/** Même limite que dans Scene.module.css. */
export const PHONE_QUERY = "(max-width: 599px)";

export const currentDevice = (): DeviceKind => (matchMedia(PHONE_QUERY).matches ? "phone" : "mac");

// Partagé plutôt qu'un <link rel="preload"> : Safari télécharge alors le fichier deux fois.
const downloads: Partial<Record<DeviceKind, Promise<ArrayBuffer>>> = {};

export function downloadModel(kind: DeviceKind) {
  downloads[kind] ??= fetch(urls[kind]).then((response) => {
    if (!response.ok) throw new Error(`${urls[kind]} : ${response.status}`);
    return response.arrayBuffer();
  });
  return downloads[kind];
}
