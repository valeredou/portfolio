import type { Locale } from "@/content";
import { terminal } from "@/content/terminal";
import type { Line } from "./commands";

// Les deux commandes qui se jouent : `wk update` et `run marathon`. Aucun dessin ne dépasse 32 caractères, la
// largeur du terminal sur un téléphone de 320 px.

/** Après `wait` ms, retire les `drop` dernières lignes de la réponse et ajoute `lines`. */
export type Step = { wait: number; drop?: number; lines: Line[] };

const WIDTH = 32;
const bar = (part: number, size: number) => "#".repeat(Math.round(part * size)).padEnd(size, ".");

/** Comme une vraie erreur système : la même dans les deux langues. Le numéro est celui affiché au démarrage. */
const FATAL = "FATAL graph-gateway[4402] SIGSEGV @ 0x7FFE3A9C04D8";
const DUMP = `
  E_QX7-0x8F3A21  shard 14/9  rc=-2147483648
  r0=00FF13A7 r1=7C4E09B1 r2=DEADBEEF pc=0000002A
  checksum: 0x8F3A21 != 0x8F3A21`.slice(1);

const SKULL = String.raw`
     .-''''''-.
   .'          '.
  /              \
 |                |
 |,  .-.    .-.  ,|
 | )(__/    \__)( |
 |/      /\      \|
 (_      ^^      _)
  \__|IIIIIIII|__/
   | \IIIIIIII/ |
   \            /
    '----------'`.slice(1);

/** Services inventés, démarrés en rafale avant ceux qui ont quelque chose à dire. */
const SERVICES =
  "wk-core auth-proxy event-bus queue-worker mail-relay image-resizer search-index feature-flags rate-limiter session-store cron-runner metrics-agent log-shipper pdf-printer webhook-router graph-gateway secret-keeper blockchain-toaster".split(
    " ",
  );

export function update(lang: Locale): Step[] {
  const { start, logs, progress, joke } = terminal[lang].update;
  const percents = [7, 23, 41, 58, 76, 90, 98, 99];
  return [
    { wait: 0, lines: [[start]] },
    ...SERVICES.map((name, i) => ({
      wait: 45,
      lines: [[{ art: `[init] ${name}:${8001 + i} pid ${4207 + i * 13}` }]],
    })),
    // Des rafales et des pauses, comme de vrais journaux.
    ...logs.map((log, i) => ({ wait: i % 4 ? 90 : 380, lines: [[{ art: log }]] })),
    ...percents.map((percent, i) => ({
      wait: 170,
      drop: i ? 1 : 0,
      lines: [[{ art: `${progress} [${bar(percent / 100, 14)}] ${percent} %` }]],
    })),
    { wait: 1300, lines: [[{ alarm: FATAL }], [{ art: DUMP, alarm: true }]] },
    { wait: 250, lines: [[{ art: SKULL, alarm: true }]] },
    { wait: 1200, lines: [[joke]] },
  ];
}

const STRIDES = [
  ["  O ", String.raw` /|\_`, " / >"],
  ["  O ", " <|/", String.raw`  |\ `],
  ["  O ", String.raw` _|\ `, String.raw` < \ `],
  ["  O ", "  |> ", " /| "],
];
const WALL = "[##]";
const CRASH = ["        *   * [##]", "      *   x   [##]", String.raw`  _/\__/\_\O* [##]`];
const GROUND = "__.___,____.__";
const RUNNER = 5;
/** Km où tout s'arrête, et celui où le mur apparaît. */
const END = 30;
const SIGHT = 26;

const scene = (rows: string[], at: number, km: number) =>
  [
    ...rows,
    GROUND.repeat(4).slice(at % GROUND.length, (at % GROUND.length) + WIDTH),
    `km ${String(km).padStart(2)}/42 [${bar(km / 42, 21)}]`,
  ].join("\n");

export function marathon(lang: Locale): Step[] {
  const { start, kilometers, wall, end } = terminal[lang].marathon;
  const comments = new Map<number, string>(kilometers);
  const steps: Step[] = [{ wait: 0, lines: [[start]] }];
  for (let i = 0; i < END * 2; i++) {
    const km = Math.floor(i / 2);
    const comment = i % 2 ? undefined : comments.get(km);
    const near = (i - SIGHT * 2) / ((END - SIGHT) * 2);
    const x = Math.round(WIDTH - WALL.length - near * (WIDTH - WALL.length - RUNNER - 6));
    const rows = STRIDES[i % STRIDES.length].map((row) => {
      const body = " ".repeat(RUNNER) + row;
      return near < 0 ? body : body.padEnd(x) + WALL;
    });
    steps.push({
      // Le temps de lire chaque commentaire ; vers la fin, il ralentit.
      wait: 110 + (comment ? 190 : 0) + (near > 0 ? 90 : 0),
      drop: i ? 1 : 0,
      lines: [...(comment ? [[comment]] : []), [{ art: scene(rows, i, km) }]],
    });
  }
  return [
    ...steps,
    {
      wait: 200,
      drop: 1,
      lines: [[{ alarm: wall }], [{ art: scene(CRASH, END * 2, END), alarm: true }]],
    },
    ...end.map((line) => ({ wait: 1100, lines: [[line]] })),
  ];
}
