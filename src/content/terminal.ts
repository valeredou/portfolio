import type { Locale } from "./index";

// Textes propres au terminal. Tout le reste (projets, contact, CV) vient de fr.ts et en.ts.
const fr = {
  /** Présents dès le chargement de la page ; le reste arrive à l'ouverture. */
  shell: {
    open: "Terminal",
    title: "Terminal",
    input: "Commande",
    output: "Réponses",
    close: "Fermer le terminal",
    suggestions: "Commandes proposées",
  },
  welcome: ["Tapez ", " pour voir les commandes, ", " pour sortir."],
  commands: {
    help: "voir les commandes",
    whoami: "qui je suis",
    ls: "lister les projets",
    open: "ouvrir un projet",
    cv: "ouvrir mon CV",
    contact: "me contacter",
    dd: "couper ou remettre le raccourci «\u00a0dd\u00a0»",
    clear: "effacer l'écran",
    exit: "sortir",
  },
  project: "projet",
  unknown: "Commande inconnue\u00a0:",
  unknownProject: "Projet inconnu\u00a0:",
  which: "Quel projet\u00a0?",
  maybe: "Vous cherchiez",
  or: "\u00a0? Sinon,",
  list: "liste les commandes.",
  opened: "Ouvert dans un nouvel onglet\u00a0:",
  shortcutOff:
    "Raccourci «\u00a0dd\u00a0» coupé. Le bouton Terminal reste là, et pour le remettre\u00a0:",
  shortcutOn: "Raccourci «\u00a0dd\u00a0» remis.",
  shortcutRefused: "Votre navigateur n'a pas voulu retenir ce choix.",
  nothing: "Rien à effacer.",
  sudo: "Pas besoin\u00a0: ici, tout est déjà public.",
};

const en: typeof fr = {
  shell: {
    open: "Terminal",
    title: "Terminal",
    input: "Command",
    output: "Answers",
    close: "Close the terminal",
    suggestions: "Suggested commands",
  },
  welcome: ["Type ", " to see the commands, ", " to leave."],
  commands: {
    help: "show the commands",
    whoami: "who I am",
    ls: "list the projects",
    open: "open a project",
    cv: "open my CV",
    contact: "get in touch",
    dd: "turn the “dd” shortcut off or on",
    clear: "clear the screen",
    exit: "leave",
  },
  project: "project",
  unknown: "Unknown command:",
  unknownProject: "Unknown project:",
  which: "Which project?",
  maybe: "Did you mean",
  or: "? Otherwise,",
  list: "lists the commands.",
  opened: "Opened in a new tab:",
  shortcutOff: "“dd” shortcut off. The Terminal button is still there, and to turn it back on:",
  shortcutOn: "“dd” shortcut back on.",
  shortcutRefused: "Your browser refused to remember this choice.",
  nothing: "Nothing to clear.",
  sudo: "No need: everything here is already public.",
};

export const terminal: Record<Locale, typeof fr> = { fr, en };
export type Shell = (typeof fr)["shell"];
