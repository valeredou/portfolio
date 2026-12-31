import Image from "next/image";
import { contents, images, type Locale, logos, type Slug, screens, tech } from "@/content";
import styles from "./ProjectDetails.module.css";

type Props = { lang: Locale; slug: Slug; titleId?: string; modal?: boolean };

/** Le contenu d'un projet, commun à sa page et à sa modale. */
export function ProjectDetails({ lang, slug, titleId, modal = false }: Props) {
  const { projects, projectPage, sections } = contents[lang];
  const project = projects[slug];
  const image = images[slug];
  const logo = logos[slug];
  const Title = modal ? "h2" : "h1";
  const Subtitle = modal ? "h3" : "h2";

  return (
    <div className={styles.details}>
      <Title id={titleId} tabIndex={modal ? -1 : undefined} className={styles.title}>
        {project.name}
      </Title>
      <p className={styles.context}>{project.context}</p>
      <p className={styles.summary}>{project.summary}</p>
      {logo && (
        <Image
          className={`${styles.image} ${styles.logo}`}
          src={logo}
          alt={project.name}
          sizes="300px"
          preload={!modal}
        />
      )}
      {image && "imageAlt" in project && (
        <Image
          className={styles.image}
          src={image}
          alt={project.imageAlt}
          sizes="(max-width: 800px) 100vw, 730px"
          preload={!modal}
        />
      )}
      {"screens" in project && (
        <figure className={styles.screens}>
          {(["seine", "home", "leaderboard"] as const).map((screen) => (
            <Image
              key={screen}
              src={screens[screen]}
              alt={project.screens[screen]}
              sizes="(max-width: 600px) 100vw, 240px"
            />
          ))}
          <figcaption>
            {project.screensNote}{" "}
            <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>
          </figcaption>
        </figure>
      )}
      <div className={styles.columns}>
        <div>
          <Subtitle>{projectPage.work}</Subtitle>
          <ul>
            {project.work.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
        <div>
          <Subtitle>{projectPage.role}</Subtitle>
          <p>{project.role}</p>
          <Subtitle>{projectPage.tech}</Subtitle>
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
    </div>
  );
}
