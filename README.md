# Portfolio

Site de Valère Douillé, développeur front-end freelance. Next.js, TypeScript, CSS modules, deux langues (`/fr` et `/en`), pages statiques.

## Installer

Prérequis : Node 24 et pnpm 12 (`npm install -g pnpm@12`).

```bash
pnpm install
pnpm exec playwright install chromium webkit   # pour les tests de navigateur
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
pnpm test                   # Vitest, sans build ni navigateur
pnpm exec vitest            # relance les tests pendant le développement
pnpm build && pnpm test:e2e # Playwright et axe, sur le dernier build
```

Les fichiers `tests/*.test.ts` couvrent les calculs et la logique. Les tests React
(`*.test.tsx`) utilisent jsdom et Testing Library. Les scénarios `*.spec.ts` vérifient
le site compilé dans Chromium. Le tag `@webkit` ajoute un passage dans WebKit pour
les interactions sensibles au moteur de rendu.

## Textes

`src/content/fr.ts` fait foi et définit la structure ; `src/content/en.ts` doit contenir les mêmes clés, sinon le build échoue. Les données communes aux deux langues sont dans `src/content/index.ts`. Les textes propres au terminal (« dd » sur l'accueil) sont dans `src/content/terminal.ts`, dans les deux langues.
