import type { StaticImageData } from "next/image";
import esurvey from "./e-survey.jpg";
import esurveyCover from "./e-survey-cover.webp";
import { en } from "./en";
import { fr } from "./fr";
import reconomiaLogo from "./reconomia-logo.webp";
import staminaHome from "./stamina-home.webp";
import staminaLeaderboard from "./stamina-leaderboard.webp";
import staminaSeine from "./stamina-seine.webp";

// Même structure que le français, avec d'autres textes : une clé ou un élément de liste oublié casse le build.
type Translated<T> = T extends string ? string : { readonly [K in keyof T]: Translated<T[K]> };
export type Content = Translated<typeof fr>;

export type Locale = "fr" | "en";
export type Slug = keyof Content["projects"];

export const contents: Record<Locale, Content> = { fr, en };
export const locales = Object.keys(contents) as Locale[];
export const slugs = Object.keys(fr.projects) as Slug[];

// Données identiques dans les deux langues.
export const name = "Valère Douillé";
export const email = "contact@valeredouille.com";
export const github = "https://github.com/valeredou";
export const linkedin = "https://www.linkedin.com/in/valeredouille/";

/** Modèles de public/models, sous licence CC BY 4.0 : ce crédit doit rester sur le site. */
export const models = [
  {
    title: "MacBook Pro PROLED XDR",
    author: "Ranguel",
    url: "https://sketchfab.com/3d-models/macbook-pro-proled-xdr-3e67c4dc4c124d94a33489f844584d08",
  },
  {
    title: "iPhone 12 Pro",
    author: "DatSketch",
    url: "https://sketchfab.com/3d-models/iphone-12-pro-05dfc991665e45c68c8b7062136c0c6e",
  },
];

export const tech: Record<Slug, string> = {
  "mobility-business": "React, Next.js, TypeScript, GraphQL, TanStack Query, MUI, Playwright",
  stamina: "React Native, Expo, TypeScript, React Three Fiber, Supabase, Reanimated",
  reconomia: "React Native, Expo, TypeScript, React Context, XState, Keycloak, Reanimated",
  "e-survey": "React, MobX, Framer Motion, Laravel, Couchbase",
};

export const images: Partial<Record<Slug, StaticImageData>> = {
  reconomia: reconomiaLogo,
  "e-survey": esurvey,
};

/** Images des cases de l'accueil. Un projet sans visuel publiable garde sa case en verre nue. */
export const covers: Partial<Record<Slug, StaticImageData>> = {
  stamina: staminaSeine,
  "e-survey": esurveyCover,
};

/** Logos affichés entiers, sans recadrage ni fondu. */
export const logos: Partial<Record<Slug, StaticImageData>> = { reconomia: reconomiaLogo };

/** Captures de Stamina, dans l'ordre d'affichage. */
export const screens = {
  seine: staminaSeine,
  home: staminaHome,
  leaderboard: staminaLeaderboard,
};

export const projectPath = (lang: Locale, slug: Slug) =>
  `/${lang}/${contents[lang].sections.projects.id}/${slug}`;
