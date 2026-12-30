// Les 78 touches du modèle, de l'écran vers le pavé tactile et de gauche à droite : du QWERTY américain.
const rows = [
  "Escape F1 F2 F3 F4 F5 F6 F7 F8 F9 F10 F11 F12 TouchID",
  "Backquote Digit1 Digit2 Digit3 Digit4 Digit5 Digit6 Digit7 Digit8 Digit9 Digit0 Minus Equal Backspace",
  "Tab KeyQ KeyW KeyE KeyR KeyT KeyY KeyU KeyI KeyO KeyP BracketLeft BracketRight Backslash",
  "CapsLock KeyA KeyS KeyD KeyF KeyG KeyH KeyJ KeyK KeyL Semicolon Quote Enter",
  "ShiftLeft KeyZ KeyX KeyC KeyV KeyB KeyN KeyM Comma Period Slash ShiftRight",
  "Fn ControlLeft AltLeft MetaLeft Space MetaRight AltRight ArrowLeft ArrowUp ArrowDown ArrowRight",
];
export const codes = rows.join(" ").split(" ");

/** Ce qui est imprimé sur les touches à caractères, sans puis avec Majuscule. */
const prints: Record<string, string> = {
  ...{ Backquote: "`~", Digit1: "1!", Digit2: "2@", Digit3: "3#", Digit4: "4$", Digit5: "5%" },
  ...{ Digit6: "6^", Digit7: "7&", Digit8: "8*", Digit9: "9(", Digit0: "0)", Minus: "-_" },
  ...{ Equal: "=+", BracketLeft: "[{", BracketRight: "]}", Backslash: "\\|", Semicolon: ";:" },
  ...{ Quote: "'\"", Comma: ",<", Period: ".>", Slash: "/?", Space: " " },
};
for (const code of codes) if (/^Key.$/.test(code)) prints[code] = code[3].toLowerCase() + code[3];

/** Numéro de la touche qui porte le caractère tapé ; sinon, celle qui est au même endroit. -1 si aucune. */
export function keyFor({ key, code }: { key: string; code: string }) {
  const printed = key.length === 1 ? codes.findIndex((c) => prints[c]?.includes(key)) : -1;
  return printed < 0 ? codes.indexOf(code) : printed;
}

/** Ce qu'une touche cliquée écrit : un caractère, "Enter", "Backspace", ou rien. */
export function written(index: number) {
  const code = codes[index];
  return prints[code]?.[0] ?? (/^(Enter|Backspace)$/.test(code) ? code : "");
}

export const D = codes.indexOf("KeyD");
/** Entre les deux « d », en ms : au vrai clavier, puis à la souris ou au doigt, plus lents (double clic de macOS). */
export const DOUBLE_TYPED = 300;
export const DOUBLE_CLICKED = 500;

/** Vrai au second « d » assez rapproché. Toute autre touche remet à zéro. */
export function createDouble() {
  let last = Number.NEGATIVE_INFINITY;
  return (index: number, now: number, delay: number) => {
    const double = index === D && now - last <= delay;
    last = index === D && !double ? now : Number.NEGATIVE_INFINITY;
    return double;
  };
}

// WCAG 2.1.4 : un raccourci fait de lettres doit pouvoir être coupé. Commande `dd off` du terminal.
const STORAGE = "dd";
export function shortcutOn() {
  try {
    return localStorage.getItem(STORAGE) !== "off";
  } catch {
    return true; // stockage bloqué par le navigateur
  }
}
/** Rend faux si le navigateur refuse de retenir le choix. */
export function setShortcut(on: boolean) {
  try {
    if (on) localStorage.removeItem(STORAGE);
    else localStorage.setItem(STORAGE, "off");
    return true;
  } catch {
    return false;
  }
}
