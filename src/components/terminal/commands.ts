import { setShortcut } from "@/components/scene/keyboard/keys";
import {
  contents,
  email,
  github,
  type Locale,
  linkedin,
  name,
  projectPath,
  type Slug,
  slugs,
} from "@/content";
import { terminal } from "@/content/terminal";
import { marathon, type Step, update } from "./shows";

// Chargé à la première ouverture. Ne rend que des données : React les affiche comme du texte.

/** Du texte, un lien, une commande à lancer d'un clic, une erreur, ou un dessin que les lecteurs d'écran ignorent. */
export type Part =
  | string
  | { text: string; href: string }
  | { command: string }
  | { alarm: string }
  | { art: string; alarm?: boolean };
export type Line = Part[];
export type Result = {
  lines: Line[];
  /** Vide l'écran, retire la dernière réponse, ou sort. */
  effect?: "clear" | "undo" | "exit";
  /** Projet à ouvrir dans la page, ou fichier à ouvrir dans un autre onglet. */
  project?: string;
  file?: string;
  /** Suite de la réponse, jouée peu à peu. */
  steps?: Step[];
};

const names = Object.keys(terminal.fr.commands) as (keyof typeof terminal.fr.commands)[];
/** Commandes qui ne vont pas sans leur argument. */
const FULL: Partial<Record<string, string>> = {
  dd: "dd off",
  wk: "wk update",
  run: "run marathon",
};
const isSlug = (word: string): word is Slug => slugs.includes(word as Slug);

/** Nombre de lettres à ajouter, retirer ou changer pour passer d'un mot à l'autre. */
function distance(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + Number(a[i - 1] !== b[j - 1]));
    }
    row = next;
  }
  return row[b.length];
}

export const welcome = (lang: Locale): Line => {
  const [before, middle, after] = terminal[lang].welcome;
  return [before, { command: "help" }, middle, { command: "exit" }, after];
};

export function run(input: string, lang: Locale): Result {
  const { commands, ...text } = terminal[lang];
  const { projects, job, tagline, contact, emailLink, cv } = contents[lang];
  const [command = "", ...rest] = input.trim().toLowerCase().split(/\s+/);
  const argument = rest.join("-");
  const list = (): Line[] =>
    slugs.map((slug) => [{ command: `open ${slug}` }, projects[slug].teaser]);
  const unknown = (word: string, close?: string): Result => {
    const first = `${text.unknown} ${word}.`;
    const help = [{ command: "help" }, ` ${text.list}`];
    if (!close || close === "help") return { lines: [[`${first} `, ...help]] };
    return {
      lines: [[`${first} ${text.maybe} `, { command: close }, `${text.or} `, ...help]],
    };
  };

  switch (command) {
    case "":
      return { lines: [] };
    case "help":
      return {
        lines: names.map((name) => [
          name === "open" ? `open <${text.project}>` : { command: FULL[name] ?? name },
          commands[name],
        ]),
      };
    case "whoami":
      return { lines: [[name], [`${job} ${tagline}`], [contact.context]] };
    case "ls":
      return { lines: list() };
    case "open": {
      if (isSlug(argument)) return { lines: [], project: projectPath(lang, argument) };
      return { lines: [[argument ? `${text.unknownProject} ${argument}` : text.which], ...list()] };
    }
    case "cv":
      return { lines: [[`${text.opened} `, { text: cv.label, href: cv.href }]], file: cv.href };
    case "contact":
      return {
        lines: [
          [contact.text],
          [`${emailLink} `, { text: email, href: `mailto:${email}` }],
          [{ text: "LinkedIn", href: linkedin }, " ", { text: "GitHub", href: github }],
        ],
      };
    case "wk":
      if (argument !== "update") return unknown(input.trim(), FULL.wk);
      return { lines: [], steps: update(lang) };
    case "run":
      if (argument !== "marathon") return unknown(input.trim(), FULL.run);
      return { lines: [], steps: marathon(lang) };
    case "clear":
      return { lines: [], effect: "clear" };
    case "dd":
      if (argument === "off" || argument === "on") {
        const on = argument === "on";
        if (!setShortcut(on)) return { lines: [[text.shortcutRefused]] };
        return {
          lines: [on ? [text.shortcutOn] : [`${text.shortcutOff} `, { command: "dd on" }]],
        };
      }
      // Dans Vim, « dd » supprime une ligne.
      return { lines: [[text.nothing]], effect: "undo" };
    case "exit":
    case "quit":
    case ":q":
    case ":q!":
    case ":wq":
      return { lines: [], effect: "exit" };
    case "sudo":
      return { lines: [[text.sudo]] };
    default: {
      const close = isSlug(command)
        ? `open ${command}`
        : names.find((name) => distance(name, command) <= (command.length > 3 ? 2 : 1));
      return unknown(command, (close && FULL[close]) ?? close);
    }
  }
}

/** Complète le mot en cours, jusqu'où toutes les possibilités s'accordent. */
export function complete(input: string) {
  const start = input.toLowerCase().trimStart();
  const all = [
    ...names,
    ...slugs.map((slug) => `open ${slug}`),
    "dd off",
    "dd on",
    "wk update",
    "run marathon",
  ].filter((choice) => choice.startsWith(start) && choice.includes(" ") === start.includes(" "));
  if (!start || !all.length) return input;
  let common = all[0];
  while (!all.every((choice) => choice.startsWith(common))) common = common.slice(0, -1);
  return common === "open" ? "open " : common;
}
