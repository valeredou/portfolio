import type { Metadata } from "next";
import { Fragment } from "react";
import { Glass } from "@/components/glass/Glass";
import { Header } from "@/components/Header";
import { ProjectDetails } from "@/components/ProjectDetails";
import { Projects } from "@/components/Projects";
import { Scene } from "@/components/scene/Scene";
import { Terminal } from "@/components/terminal/Terminal";
import {
  contents,
  email,
  github,
  type Locale,
  linkedin,
  models,
  name,
  projectPath,
  slugs,
} from "@/content";
import { terminal } from "@/content/terminal";
import styles from "./page.module.css";

type Props = { params: Promise<{ lang: Locale }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { title, job, tagline } = contents[(await params).lang];
  return { title, description: `${job} ${tagline}` };
}

export default async function HomePage({ params }: Props) {
  const { lang } = await params;
  const { job, tagline, sections, projects, projectPage, path, contact, credits, emailLink, cv } =
    contents[lang];

  return (
    <>
      <Header lang={lang} />
      <main id="main" tabIndex={-1} className={styles.main}>
        <Scene
          name={name}
          lead={`${job} ${tagline}`}
          links={[
            { label: "GitHub", href: github },
            { label: "LinkedIn", href: linkedin },
            { label: emailLink, href: `mailto:${email}` },
            cv,
          ]}
          terminal={<Terminal lang={lang} shell={terminal[lang].shell} />}
        >
          <Glass />
          <section id={sections.projects.id} aria-labelledby="projects-title">
            <h2 id="projects-title" data-calm>
              {sections.projects.title}
            </h2>
            <Projects
              close={projectPage.close}
              projects={slugs.map((slug) => ({
                href: projectPath(lang, slug),
                name: projects[slug].name,
                teaser: projects[slug].teaser,
                pageTitle: `${projects[slug].name}, ${name}`,
                titleId: `${slug}-title`,
                details: <ProjectDetails lang={lang} slug={slug} titleId={`${slug}-title`} modal />,
              }))}
            />
          </section>

          <section id={sections.path.id} aria-labelledby="path-title">
            <h2 id="path-title">{sections.path.title}</h2>
            <ol className={styles.path} data-calm>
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
            <a className={styles.cta} href={`mailto:${email}`} data-pane>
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
            <div className={styles.reach} data-calm>
              <p>{contact.context}</p>
              <p>{contact.text}</p>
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
                <li>
                  <a href={cv.href}>{cv.label}</a>
                </li>
              </ul>
            </div>
          </section>

          <p className={styles.credits} data-calm>
            {credits.models}{" "}
            {models.map(({ title, author, url }, i) => (
              <Fragment key={title}>
                {i > 0 && ` ${credits.and} `}
                <a href={url}>{title}</a> {credits.by} {author}
              </Fragment>
            ))}
            , {credits.changes} <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>
            .
          </p>
        </Scene>
      </main>
    </>
  );
}
