# Portfolio

Site de Valère Douillé, développeur front-end freelance. Next.js, TypeScript, CSS modules, deux langues (`/fr` et `/en`), pages statiques.

## Installer

Prérequis : Node 24 et pnpm 12 (`npm install -g pnpm@12`).

```bash
pnpm install
pnpm exec playwright install chromium   # une fois, pour les tests
```

## Lancer

```bash
pnpm dev                    # développement, http://localhost:3000
pnpm build && pnpm start    # version de production
```

## Tester

```bash
pnpm typecheck
pnpm lint                   # Biome ; `pnpm format` corrige
pnpm build && pnpm test     # Playwright et axe, sur le dernier build
```

## Textes

`src/content/fr.ts` fait foi et définit la structure ; `src/content/en.ts` doit contenir les mêmes clés, sinon le build échoue. Les données communes aux deux langues sont dans `src/content/index.ts`.
