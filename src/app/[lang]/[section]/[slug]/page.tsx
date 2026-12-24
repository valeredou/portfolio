import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Header } from "@/components/Header";
import { contents, images, type Locale, locales, name, type Slug, slugs, tech } from "@/content";
import styles from "./page.module.css";

type Props = { params: Promise<{ lang: Locale; slug: Slug }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return locales.flatMap((lang) =>
    slugs.map((slug) => ({ lang, section: contents[lang].sections.projects.id, slug })),
  );
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, slug } = await params;
  const project = contents[lang].projects[slug];
  return { title: `${project.name}, ${name}`, description: project.summary };
}

export default async function ProjectPage({ params }: Props) {
  const { lang, slug } = await params;
  const { title, projects, projectPage, sections } = contents[lang];
  const project = projects[slug];
  const image = images[slug];

  return (
    <>
      <Header lang={lang} slug={slug} />
      <main id="main" tabIndex={-1} className={styles.main}>
        <p className={styles.author}>
          <Link href={`/${lang}`}>{title}</Link>
        </p>
        <article className={styles.panel}>
          <h1>{project.name}</h1>
          <p className={styles.context}>{project.context}</p>
          <p className={styles.summary}>{project.summary}</p>
          {image && "imageAlt" in project && (
            <Image
              className={styles.image}
              src={image}
              alt={project.imageAlt}
              sizes="(max-width: 800px) 100vw, 730px"
              preload
            />
          )}
          <div className={styles.columns}>
            <div>
              <h2>{projectPage.work}</h2>
              <ul>
                {project.work.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
            <div>
              <h2>{projectPage.role}</h2>
              <p>{project.role}</p>
              <h2>{projectPage.tech}</h2>
              <p>{tech[slug]}</p>
            </div>
          </div>
          {"url" in project ? (
            <a className={styles.action} href={project.url}>
              {projectPage.visit}
            </a>
          ) : (
            <a className={styles.action} href={`/${lang}#${sections.contact.id}`}>
              {projectPage.similar}
            </a>
          )}
        </article>
      </main>
    </>
  );
}
