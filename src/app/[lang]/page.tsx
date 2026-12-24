import type { Metadata } from "next";
import Link from "next/link";
import { Header } from "@/components/Header";
import {
  contents,
  email,
  github,
  type Locale,
  linkedin,
  name,
  projectPath,
  slugs,
} from "@/content";
import styles from "./page.module.css";

type Props = { params: Promise<{ lang: Locale }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { title, job, tagline } = contents[(await params).lang];
  return { title, description: `${job} ${tagline}` };
}

export default async function HomePage({ params }: Props) {
  const { lang } = await params;
  const { job, tagline, sections, projects, path, contact } = contents[lang];

  return (
    <>
      <Header lang={lang} />
      <main id="main" tabIndex={-1} className={styles.main}>
        <div className={styles.intro}>
          <h1>{name}</h1>
          <p>
            {job} {tagline}
          </p>
        </div>

        <section id={sections.projects.id} aria-labelledby="projects-title">
          <h2 id="projects-title">{sections.projects.title}</h2>
          <ul className={styles.projects}>
            {slugs.map((slug) => (
              <li key={slug}>
                <Link href={projectPath(lang, slug)}>
                  <h3>{projects[slug].name}</h3>
                  <p>{projects[slug].teaser}</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section id={sections.path.id} aria-labelledby="path-title">
          <h2 id="path-title">{sections.path.title}</h2>
          <ol className={styles.path}>
            {path.map(({ dates, company, text }) => (
              <li key={dates}>
                <p className={styles.dates}>{dates}</p>
                <div>
                  <h3>{company}</h3>
                  <p>{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section id={sections.contact.id} aria-labelledby="contact-title">
          <h2 id="contact-title">{sections.contact.title}</h2>
          <p>{contact.context}</p>
          <p>{contact.text}</p>
          <a className={styles.cta} href={`mailto:${email}`}>
            {contact.cta}
            <svg
              width="26"
              height="26"
              viewBox="0 0 26 26"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M4 13h18M14.5 5.5 22 13l-7.5 7.5" />
            </svg>
          </a>
          <ul className={styles.links}>
            <li>
              <a href={`mailto:${email}`}>{email}</a>
            </li>
            <li>
              <a href={linkedin}>LinkedIn</a>
            </li>
            <li>
              <a href={github}>GitHub</a>
            </li>
          </ul>
        </section>
      </main>
    </>
  );
}
