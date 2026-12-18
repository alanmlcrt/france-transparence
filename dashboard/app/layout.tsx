import { Host_Grotesk, JetBrains_Mono } from "next/font/google";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { ViewTransition } from "react";
import { Cockpit, Theme } from "@/components/cockpit";
import { CommandPalette } from "@/components/command-palette";
import { Marque, MenuMobile, NavLiens } from "@/components/nav-liens";
import "./globals.css";

const host = Host_Grotesk({
  subsets: ["latin"],
  variable: "--font-host",
});
const mono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
});

const description =
  "Les délibérations et comptes rendus des conseils municipaux, collectés " +
  "commune par commune, avec les budgets et les comptes publics disponibles.";

export const metadata: Metadata = {
  title: {
    default: "France Transparence, les délibérations des collectivités",
    template: "%s | France Transparence",
  },
  description,
  openGraph: {
    type: "website",
    locale: "fr_FR",
    siteName: "France Transparence",
    title: "France Transparence, les délibérations des collectivités",
    description,
  },
  other: {
    "page-type": "software",
    "site-kind": "software",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#eef0f3" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0c0e" },
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      suppressHydrationWarning
      className={`${host.variable} ${mono.variable}`}
      lang="fr"
      data-type="software"
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              'try{if(localStorage.getItem("ft-theme")==="dark")document.documentElement.classList.add("dark")}catch{}',
          }}
        />
      </head>
      <body>
        <a href="#contenu" className="saut-contenu">
          Aller au contenu
        </a>
        <Cockpit>
          <header className="site-header">
            <div className="wrap barre">
              <Marque />
              <NavLiens />
              <div className="barre-actions">
                <CommandPalette />
                <Theme />
                <MenuMobile />
              </div>
            </div>
          </header>
          <main id="contenu" className="site-main">
            <ViewTransition default="page">
              <div className="wrap">{children}</div>
            </ViewTransition>
          </main>
          <Pied />
        </Cockpit>
      </body>
    </html>
  );
}

function Pied() {
  return (
    <footer className="site-footer sans-impression">
      <div className="wrap">
        <div>
          <p className="font-medium">France Transparence</p>
          <p className="meta mt-2 max-w-[52ch]">
            Chaque décision renvoie à son acte, chaque donnée financière à sa
            source publique.
          </p>
        </div>
        <nav aria-label="Pied de page" className="pied-liens">
          <Link href="/collectivites" className="hover:text-accent">Collectivités</Link>
          <Link href="/reunions" className="hover:text-accent">Réunions</Link>
          <Link href="/sources" className="hover:text-accent">Sources</Link>
        </nav>
      </div>
    </footer>
  );
}
