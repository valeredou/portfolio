import type { Metadata } from "next";
import Link from "next/link";
import { Header } from "@/components/Header";
import { ProjectDetails } from "@/components/ProjectDetails";
import { contents, type Locale, locales, name, type Slug, slugs } from "@/content";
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

  return (
    <>
      <Header lang={lang} slug={slug} />
      <main id="main" tabIndex={-1} className={styles.main}>
        <p className={styles.author}>
          <Link href={`/${lang}`}>{contents[lang].title}</Link>
        </p>
        <article className={styles.panel}>
          <ProjectDetails lang={lang} slug={slug} />
        </article>
      </main>
    </>
  );
}
