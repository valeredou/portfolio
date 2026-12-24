import { locales } from "@/content";
import "../globals.css";

export const dynamicParams = false;

export function generateStaticParams() {
  return locales.map((lang) => ({ lang }));
}

export default async function RootLayout({ children, params }: LayoutProps<"/[lang]">) {
  return (
    <html lang={(await params).lang} data-scroll-behavior="smooth">
      <body>{children}</body>
    </html>
  );
}
