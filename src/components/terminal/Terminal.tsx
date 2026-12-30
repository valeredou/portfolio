"use client";

import { type KeyboardEvent, type MouseEvent, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { bridge } from "@/components/scene/keyboard/bridge";
import type { Locale } from "@/content";
import type { Shell } from "@/content/terminal";
import type { Line, Part } from "./commands";
import type { Step } from "./shows";
import styles from "./Terminal.module.css";

type Entry = { id: number; input?: string; lines: Line[] };

const SUGGESTIONS = ["help", "whoami", "ls", "cv", "contact", "exit"];
const loadCommands = () => import("./commands");

/** Le clavier d'iOS recouvre la page sans la réduire : la fenêtre se cale sur la partie visible. */
function fit({ style }: HTMLElement, height = visualViewport?.height) {
  style.setProperty("--top", `${visualViewport?.offsetTop ?? 0}px`);
  style.setProperty("--height", `${height}px`);
}

/**
 * Le bouton et la boîte de dialogue. Le champ existe dès le départ : iOS n'ouvre son clavier que si le focus est
 * donné pendant le geste, avant l'arrivée des commandes, chargées à part.
 */
export function Terminal({ lang, shell }: { lang: Locale; shell: Shell }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const log = useRef<HTMLDivElement>(null);
  /** Dans l'écran 3D quand c'est possible ; sinon, une fenêtre de verre. */
  const [place, setPlace] = useState<"glass" | "screen">("glass");
  const [entries, setEntries] = useState<Entry[]>([]);
  const commands = useRef<((input: string) => string) | null>(null);
  /** Interrompt la réponse en train de se jouer. */
  const interrupt = useRef<(() => void) | null>(null);
  const history = useRef({ lines: [] as string[], at: 0, next: 1 });

  const show = () => {
    const box = dialog.current;
    if (!box || box.open) return;
    const next = bridge.canHost() ? "screen" : "glass";
    // Avant showModal, dans le même geste.
    flushSync(() => setPlace(next));
    bridge.screen = next === "screen" ? panel.current : null;
    bridge.open = next === "screen";
    bridge.wake();
    if (visualViewport && matchMedia("(hover: none)").matches) {
      // iOS décale toute la page si son clavier va couvrir la saisie : on lui laisse d'emblée la moitié basse,
      // puis la vraie hauteur s'applique, même si aucun clavier n'est venu.
      fit(box, visualViewport.height / 2);
      setTimeout(fit, 1000, box);
    }
    box.showModal();
    field.current?.focus();
    loadCommands().then(({ welcome }) =>
      setEntries((before) => (before.length ? before : [{ id: 0, lines: [welcome(lang)] }])),
    );
  };

  const play = async (id: number, steps: Step[]) => {
    const add = (lines: Line[], drop = 0) =>
      setEntries((before) =>
        before.map((entry) =>
          entry.id === id
            ? { ...entry, lines: [...entry.lines.slice(0, entry.lines.length - drop), ...lines] }
            : entry,
        ),
      );
    let stopped = false;
    interrupt.current = () => {
      stopped = true;
      interrupt.current = null;
      add([["^C"]]);
    };
    // Mouvement réduit : la fin, tout de suite.
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    for (const { wait, drop, lines } of steps) {
      if (!still) await new Promise((resolve) => setTimeout(resolve, wait));
      if (stopped) return;
      add(lines, drop);
    }
    interrupt.current = null;
  };

  const submit = async (input: string) => {
    const playing = interrupt.current;
    playing?.();
    if (playing && !input.trim()) return;
    const { run } = await loadCommands();
    const { current: past } = history;
    if (input.trim()) past.lines.push(input);
    past.at = past.lines.length;
    const { lines, effect, project, file, steps } = run(input, lang);
    const entry = { id: past.next++, input, lines };
    if (effect === "clear") setEntries([]);
    else if (effect === "undo") {
      setEntries((before) => (before.length ? before.slice(0, -1) : [entry]));
    } else if (effect !== "exit" && !project) setEntries((before) => [...before, entry]);
    if (effect === "exit" || project) dialog.current?.close();
    if (steps) play(entry.id, steps);
    if (file) open(file, "_blank", "noopener");
    // La modale du projet suit l'adresse, voir Projects.tsx.
    if (project) window.history.pushState(null, "", project);
  };

  const type = (key: string) => {
    const input = field.current;
    if (!input || !key) return;
    if (key === "Enter") return input.form?.requestSubmit();
    const { selectionStart, selectionEnd, value } = input;
    const end = selectionEnd ?? value.length;
    const start = selectionStart ?? end;
    if (key !== "Backspace") input.setRangeText(key, start, end, "end");
    else input.setRangeText("", start === end ? Math.max(start - 1, 0) : start, end, "end");
  };

  // La scène appelle toujours la dernière version de ces fonctions.
  useEffect(() => {
    bridge.onOpen = show;
    bridge.onType = type;
    bridge.onLost = () => {
      bridge.open = false;
      bridge.screen = null;
      panel.current?.removeAttribute("style");
      setPlace("glass");
    };
  });

  useEffect(() => {
    const view = window.visualViewport;
    const box = dialog.current;
    if (!view || !box) return;
    const listening = new AbortController();
    const { signal } = listening;
    const follow = () => fit(box);
    follow();
    view.addEventListener("resize", follow, { signal });
    view.addEventListener("scroll", follow, { signal });

    // Clavier ouvert, iOS laisse le doigt déplacer la page malgré `overflow: hidden`. Seules les réponses et les
    // pastilles défilent, et seulement s'il leur reste du chemin.
    let start = { x: 0, y: 0 };
    const onStart = ({ touches: [{ clientX, clientY }] }: TouchEvent) => {
      start = { x: clientX, y: clientY };
    };
    const onMove = (event: TouchEvent) => {
      // Page agrandie à deux doigts : il faut pouvoir s'y déplacer.
      if (event.touches.length > 1 || view.scale > 1.01) return;
      const x = start.x - event.touches[0].clientX;
      const y = start.y - event.touches[0].clientY;
      const sideways = Math.abs(x) > Math.abs(y);
      const area = (event.target as Element).closest(sideways ? "ul" : "[role=log]");
      if (area) {
        const { scrollLeft, scrollTop, scrollWidth, scrollHeight, clientWidth, clientHeight } =
          area;
        const [by, at, end] = sideways
          ? [x, scrollLeft, scrollWidth - clientWidth]
          : [y, scrollTop, scrollHeight - clientHeight];
        if (by > 0 ? at < end - 1 : at > 0) return;
      }
      if (event.cancelable) event.preventDefault();
    };
    box.addEventListener("touchstart", onStart, { signal, passive: true });
    box.addEventListener("touchmove", onMove, { signal, passive: false });
    return () => listening.abort();
  }, []);

  useEffect(() => {
    if (entries.length) log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [entries]);

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const { current: past } = history;
    if (event.nativeEvent.isComposing) return;
    if (event.ctrlKey && event.key === "c") interrupt.current?.();
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      const at = past.at + (event.key === "ArrowUp" ? -1 : 1);
      past.at = Math.min(Math.max(at, 0), past.lines.length);
      input.value = past.lines[past.at] ?? "";
    }
    // Tab ne complète qu'un mot commencé, curseur à la fin ; sinon il déplace le focus comme partout.
    if (event.key === "Tab" && !event.shiftKey && commands.current) {
      const completed = commands.current(input.value);
      if (completed === input.value || input.selectionEnd !== input.value.length) return;
      event.preventDefault();
      input.value = completed;
    }
  };
  useEffect(() => {
    if (entries.length) loadCommands().then(({ complete }) => (commands.current = complete));
  }, [entries.length]);

  const clickInDialog = (event: MouseEvent<HTMLDialogElement>) => {
    // Un clic sur le clavier 3D écrit dans le terminal. À côté, il ferme la fenêtre de verre ; dans l'écran, il ne
    // ferait que retirer le focus à la saisie.
    if (event.target !== dialog.current || event.defaultPrevented) return;
    if (place === "screen") field.current?.focus();
    else dialog.current?.close();
  };

  const launch = (command: string) => {
    submit(command);
    // Au doigt, garder le focus où il est : le clavier d'iOS reste comme la personne l'a laissé.
    if (matchMedia("(hover: hover)").matches) field.current?.focus();
  };
  const part = (item: Part) => {
    if (typeof item === "string") return item;
    if ("art" in item) {
      return (
        <span
          key={item.art}
          className={`${styles.art} ${item.alarm ? styles.alarm : ""}`}
          aria-hidden="true"
        >
          {item.art}
        </span>
      );
    }
    if ("alarm" in item) {
      return (
        <strong key={item.alarm} className={styles.alarm}>
          {item.alarm}
        </strong>
      );
    }
    if ("href" in item) {
      return (
        <a key={item.text} href={item.href}>
          {item.text}
        </a>
      );
    }
    return (
      <button key={item.command} type="button" onClick={() => launch(item.command)}>
        {item.command}
      </button>
    );
  };

  return (
    <>
      <button type="button" className={styles.open} onClick={show} aria-haspopup="dialog">
        <KeyboardIcon />
        <span>{shell.open}</span>
      </button>
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: au clavier, Échap et le bouton ferment */}
      <dialog
        ref={dialog}
        className={styles.dialog}
        data-part="terminal"
        data-place={place}
        aria-label={shell.title}
        onClick={clickInDialog}
        onClose={() => {
          interrupt.current?.();
          bridge.open = false;
          bridge.wake();
        }}
      >
        <div ref={panel} className={styles.panel}>
          {/* biome-ignore lint/a11y/noNoninteractiveTabindex: sans cela, Safari ne fait pas défiler les réponses au clavier */}
          <div ref={log} className={styles.log} role="log" aria-label={shell.output} tabIndex={0}>
            {entries.map(({ id, input, lines }) => (
              <div key={id} className={styles.entry}>
                {input !== undefined && (
                  <p className={styles.echo}>
                    <Prompt />
                    {input}
                  </p>
                )}
                {lines.map((line) => (
                  <p key={JSON.stringify(line)} className={isRow(line) ? styles.row : undefined}>
                    {isRow(line)
                      ? line.map((item) => <span key={JSON.stringify(item)}>{part(item)}</span>)
                      : line.map(part)}
                  </p>
                ))}
              </div>
            ))}
          </div>
          <ul className={styles.suggestions} aria-label={shell.suggestions}>
            {SUGGESTIONS.map((command) => (
              <li key={command}>
                {/* Sans cela, toucher une pastille fermerait le clavier d'iOS. */}
                <button
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => launch(command)}
                >
                  {command}
                </button>
              </li>
            ))}
          </ul>
          <form
            className={styles.form}
            onSubmit={(event) => {
              event.preventDefault();
              const input = field.current;
              if (!input) return;
              submit(input.value);
              input.value = "";
            }}
          >
            <Prompt />
            <input
              ref={field}
              aria-label={shell.input}
              autoCapitalize="off"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="go"
              onKeyDown={onKeyDown}
            />
          </form>
          <button
            type="button"
            className={styles.close}
            aria-label={shell.close}
            onClick={() => dialog.current?.close()}
          >
            <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
              <path d="m2.5 2.5 11 11M13.5 2.5l-11 11" />
            </svg>
          </button>
        </div>
      </dialog>
    </>
  );
}

/** Une commande et son explication, en deux colonnes. */
const isRow = ([first, second, ...rest]: Line) =>
  !rest.length && typeof second === "string" && (typeof first !== "string" || first.includes("<"));

const Prompt = () => (
  <span className={styles.prompt} aria-hidden="true">
    ~ %{" "}
  </span>
);

/** Dessin original : cadre, deux rangées de touches et la barre d'espace. */
const KeyboardIcon = () => (
  <svg width="26" height="20" viewBox="0 0 26 20" aria-hidden="true">
    <rect x="1" y="2" width="24" height="16" rx="4.2" />
    <path d="M5.8 6.9h.01M10.6 6.9h.01M15.4 6.9h.01M20.2 6.9h.01M8.2 10.1h.01M13 10.1h.01M17.8 10.1h.01M8.8 13.6h8.4" />
  </svg>
);
