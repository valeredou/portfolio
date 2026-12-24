import type { Metadata } from "next";
import "./globals.css";
import styles from "./[lang]/page.module.css";

export const metadata: Metadata = { title: "Page introuvable / Page not found" };

export default function GlobalNotFound() {
  return (
    <html lang="fr">
      <body>
        <main className={styles.main}>
          <section>
            <h1>Page introuvable</h1>
            <p>
              <a href="/fr">Retour à l'accueil</a>
            </p>
            <p lang="en">
              Page not found. <a href="/en">Back to the home page</a>
            </p>
          </section>
        </main>
      </body>
    </html>
  );
}
