"use client";

import Image, { type StaticImageData } from "next/image";
import { usePathname } from "next/navigation";
import { type MouseEvent, type ReactNode, useEffect, useRef } from "react";
import styles from "./Projects.module.css";

type Project = {
  href: string;
  name: string;
  teaser: string;
  /** Décorative : le nom et l'accroche suffisent, la modale décrit les images. */
  cover?: StaticImageData;
  logo?: StaticImageData;
  /** Titre de l'onglet quand la modale est ouverte : celui de la page projet. */
  pageTitle: string;
  titleId: string;
  details: ReactNode;
};

const opensElsewhere = (event: MouseEvent) =>
  event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;

/**
 * Les cases sont de vrais liens. Le clic change seulement l'adresse, et la modale suit l'adresse :
 * Retour la ferme, Avancer la rouvre, recharger sert la page projet.
 */
export function Projects({ projects, close }: { projects: Project[]; close: string }) {
  const pathname = usePathname();
  const current = projects.findIndex(({ href }) => href === pathname);
  const pageTitle = projects[current]?.pageTitle;
  const tiles = useRef<(HTMLAnchorElement | null)[]>([]);
  const dialogs = useRef<(HTMLDialogElement | null)[]>([]);

  useEffect(() => {
    const dialog = dialogs.current[current];
    const tile = tiles.current[current];
    if (!dialog || !pageTitle) return;
    const homeTitle = document.title;
    document.title = pageTitle;
    // En se fermant, le <dialog> rend le focus à l'élément qui l'avait. Safari ne le donne pas au lien cliqué.
    tile?.focus({ preventScroll: true });
    dialog.showModal();
    dialog.querySelector("h2")?.focus({ preventScroll: true });
    return () => {
      dialog.close();
      document.title = homeTitle;
      // Chromium retire le focus après un Retour vers une adresse à ancre (/fr#projets).
      requestAnimationFrame(() => {
        if (document.activeElement === document.body) tile?.focus({ preventScroll: true });
      });
    };
  }, [current, pageTitle]);

  // Next ignore les entrées d'historique créées par une ancre native (#projets) : sans cela,
  // y revenir avec Retour laisserait la modale ouverte.
  useEffect(() => {
    const adopt = () => history.replaceState(null, "", location.href);
    addEventListener("hashchange", adopt);
    return () => removeEventListener("hashchange", adopt);
  }, []);

  function openProject(event: MouseEvent<HTMLAnchorElement>) {
    if (opensElsewhere(event)) return;
    event.preventDefault();
    history.pushState(null, "", event.currentTarget.href);
  }

  function clickInDialog(event: MouseEvent<HTMLDialogElement>) {
    const dialog = event.currentTarget;
    if (event.target === dialog) dialog.close(); // le contenu couvre tout le panneau : c'est un clic dehors
    const link = (event.target as Element).closest("a");
    const section = link?.hash && document.querySelector(link.hash);
    if (!section || opensElsewhere(event)) return;
    // « Un projet similaire ? » : la modale laisse place à la section Contact, sans recharger la page.
    event.preventDefault();
    dialog.close();
    history.replaceState(null, "", link.href);
    section.scrollIntoView();
    section.querySelector("a")?.focus({ preventScroll: true });
  }

  return (
    <>
      <ul className={styles.projects}>
        {projects.map(({ href, name, teaser, cover, logo }, i) => (
          <li key={href}>
            <a
              ref={(element) => {
                tiles.current[i] = element;
              }}
              href={href}
              onClick={openProject}
              data-pane
            >
              {cover && (
                <span className={styles.cover}>
                  <Image src={cover} alt="" sizes="64px" />
                  <Image src={cover} alt="" sizes="(max-width: 600px) 50vw, 300px" />
                </span>
              )}
              {logo && <Image className={styles.logo} src={logo} alt="" sizes="300px" />}
              <div className={styles.text}>
                <h3>{name}</h3>
                <p>{teaser}</p>
              </div>
            </a>
          </li>
        ))}
      </ul>
      {projects.map(({ href, titleId, details }, i) => (
        // biome-ignore lint/a11y/useKeyWithClickEvents: au clavier, Échap et le bouton ferment, et Entrée clique le lien
        <dialog
          key={href}
          ref={(element) => {
            dialogs.current[i] = element;
          }}
          className={styles.dialog}
          aria-labelledby={titleId}
          onClick={clickInDialog}
          onClose={(event) => {
            // Fermée par Échap, le bouton ou un clic dehors : l'adresse suit.
            if (!event.currentTarget.open && location.pathname === href) history.back();
          }}
        >
          <form method="dialog">
            <button type="submit" className={styles.close} aria-label={close}>
              <svg
                width="16"
                height="16"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="m2.5 2.5 11 11M13.5 2.5l-11 11" />
              </svg>
            </button>
          </form>
          <div className={styles.scroll}>{details}</div>
        </dialog>
      ))}
    </>
  );
}
