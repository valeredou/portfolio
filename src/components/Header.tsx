import { contents, type Locale, projectPath, type Slug } from "@/content";
import styles from "./Header.module.css";

/** `slug` : projet affiché, pour que le lien de langue mène à sa traduction. */
export function Header({ lang, slug }: { lang: Locale; slug?: Slug }) {
  const { skipLink, mainNav, sections } = contents[lang];
  const other = lang === "fr" ? "en" : "fr";

  // De simples <a> : une ancre native déplace aussi le focus, et changer de langue recharge la page avec le bon lang.
  return (
    <>
      <a className={styles.skipLink} href="#main">
        {skipLink}
      </a>
      <header className={styles.header}>
        <nav className={styles.nav} aria-label={mainNav}>
          <ul>
            {Object.values(sections).map(({ id, title }) => (
              <li key={id}>
                <a href={`/${lang}#${id}`}>{title}</a>
              </li>
            ))}
            <li>
              <a
                href={slug ? projectPath(other, slug) : `/${other}`}
                lang={other}
                hrefLang={other}
                aria-label={other === "fr" ? "FR, français" : "EN, English"}
              >
                {other.toUpperCase()}
              </a>
            </li>
          </ul>
        </nav>
      </header>
    </>
  );
}
