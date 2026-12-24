import type { StaticImageData } from "next/image";
import esurvey from "./e-survey.jpg";
import { en } from "./en";
import { fr } from "./fr";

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

export const tech: Record<Slug, string> = {
  "mobility-business": "React, Next.js, TypeScript, GraphQL, TanStack Query, MUI, Playwright",
  stamina: "React Native, Expo, TypeScript, React Three Fiber, Supabase, Reanimated",
  reconomia: "React Native, Expo, TypeScript, XState, Keycloak, Reanimated",
  "e-survey": "React, MobX, Framer Motion, Laravel, Couchbase",
};

export const images: Partial<Record<Slug, StaticImageData>> = { "e-survey": esurvey };

export const projectPath = (lang: Locale, slug: Slug) =>
  `/${lang}/${contents[lang].sections.projects.id}/${slug}`;
