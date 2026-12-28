import styles from "./Links.module.css";

export type Link = { label: string; href: string };

/**
 * GitHub, LinkedIn, e-mail, puis l'avatar, dans cet ordre : de vrais liens posés sur les gouttes de la scène, et le
 * verre qu'elles prennent en HTML dès qu'on entre dans la page. Invisible sans la 3D, qui place tout (dock.ts).
 */
export function Links({ links }: { links: Link[] }) {
  return (
    <div className={styles.dock} data-part="links">
      <div className={styles.shadows} data-shadows aria-hidden="true">
        {links.map(({ label }) => (
          <i key={label} />
        ))}
        <i />
      </div>
      <div className={styles.lens} data-lens aria-hidden="true" />
      <svg className={styles.edge} data-edge aria-hidden="true">
        <defs>
          <clipPath id="dock-shape">
            <path />
          </clipPath>
          <linearGradient id="dock-rim" x1="0" y1="0" x2="0.6" y2="1">
            <stop offset="0" stopColor="#fff" />
            <stop offset="0.5" stopColor="#fff" stopOpacity="0.35" />
            <stop offset="1" stopColor="#fff" />
          </linearGradient>
        </defs>
        <g clipPath="url(#dock-shape)">
          {[9, 6, 3].map((width) => (
            <path key={width} strokeWidth={width} data-shade />
          ))}
          <path strokeWidth="3" stroke="url(#dock-rim)" />
        </g>
      </svg>
      <ul>
        {links.map(({ label, href }) => (
          <li key={label}>
            <a href={href}>
              <i aria-hidden="true">
                <canvas data-icon />
                {label === "LinkedIn" && <canvas data-blue />}
              </i>
              <span>{label}</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
