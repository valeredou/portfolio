import type { Metadata } from "next";
import { Scene } from "@/components/scene/Scene";
import { contents, type Locale, name } from "@/content";
import styles from "./page.module.css";
import { Stats } from "./Stats";

// Page d'essai de la scène 3D, à retirer à l'intégration : les blocs remplacent le contenu des pages.
export const metadata: Metadata = {
  title: "Essai de la scène 3D",
  robots: { index: false, follow: false },
};

export default async function SceneTrialPage({ params }: { params: Promise<{ lang: Locale }> }) {
  const { job, tagline, mainNav, sections } = contents[(await params).lang];
  const { projects, path, contact } = sections;

  return (
    <>
      <header className={styles.header}>
        <nav aria-label={mainNav}>
          {Object.values(sections).map(({ id, title }) => (
            <a key={id} href={`#${id}`}>
              {title}
            </a>
          ))}
        </nav>
      </header>
      <main>
        <Scene name={name} lead={`${job} ${tagline}`}>
          <div className={styles.content}>
            <section id={projects.id}>
              <h2>{projects.title}</h2>
              <ul className={styles.blocks}>
                {["Bloc 1", "Bloc 2", "Bloc 3", "Bloc 4"].map((block) => (
                  <li key={block}>
                    <a href={`#${contact.id}`}>
                      <strong>{block}</strong>
                      <span>Un texte court, en vrai HTML, à la place du projet</span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
            <section id={path.id}>
              <h2>{path.title}</h2>
              <ol className={styles.steps}>
                {["Étape 1", "Étape 2", "Étape 3", "Étape 4"].map((step) => (
                  <li key={step}>
                    <strong>{step}</strong> Un texte d'essai pour juger la lecture et le défilement.
                  </li>
                ))}
              </ol>
            </section>
            <section id={contact.id}>
              <h2>{contact.title}</h2>
              <p>Bloc d'essai.</p>
              <Stats />
              <p>
                Modèles 3D :{" "}
                <a href="https://sketchfab.com/3d-models/macbook-pro-proled-xdr-3e67c4dc4c124d94a33489f844584d08">
                  MacBook Pro PROLED XDR
                </a>{" "}
                par Ranguel et{" "}
                <a href="https://sketchfab.com/3d-models/iphone-12-pro-05dfc991665e45c68c8b7062136c0c6e">
                  iPhone 12 Pro
                </a>{" "}
                par DatSketch, allégés, licence CC BY 4.0.
              </p>
            </section>
          </div>
        </Scene>
      </main>
    </>
  );
}
