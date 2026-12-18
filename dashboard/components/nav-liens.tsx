"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import { ArrowRight, Menu, X } from "lucide-react";

const LIENS = [
  { href: "/", libelle: "Accueil" },
  { href: "/collectivites", libelle: "Collectivités" },
  { href: "/reunions", libelle: "Réunions" },
  { href: "/sources", libelle: "Sources" },
];

function useEstActif() {
  const chemin = usePathname();
  return (href: string) =>
    href === "/" ? chemin === "/" : chemin === href || chemin.startsWith(`${href}/`);
}

/** Même fichier que le favicon (app/icon.svg) : une seule source pour la marque. */
export function Marque({ onClick }: { onClick?: () => void }) {
  return (
    <Link href="/" className="marque" onClick={onClick}>
      <img src="/icon.svg" alt="" width={28} height={28} className="size-7 shrink-0" />
      France Transparence
    </Link>
  );
}

export function NavLiens() {
  const estActif = useEstActif();
  return (
    <nav aria-label="Navigation principale" className="nav-liens">
      {LIENS.map(({ href, libelle }) => (
        <Link key={href} href={href} aria-current={estActif(href) ? "page" : undefined}>
          {libelle}
        </Link>
      ))}
    </nav>
  );
}

/** Menu plein écran sous 768 px. Radix garde le focus dedans et rend la main
 *  au bouton à la fermeture. */
export function MenuMobile() {
  const [ouvert, setOuvert] = useState(false);
  const estActif = useEstActif();
  const fermer = () => setOuvert(false);
  return (
    <Dialog.Root open={ouvert} onOpenChange={setOuvert}>
      <Dialog.Trigger className="btn btn--icone menu-bouton" aria-label="Ouvrir le menu">
        <Menu size={20} aria-hidden="true" />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Content className="menu" aria-describedby={undefined}>
          <Dialog.Title className="sr-only">Menu</Dialog.Title>
          <div className="wrap">
            <div className="menu-tete">
              <Marque onClick={fermer} />
              <Dialog.Close className="btn btn--icone" aria-label="Fermer le menu">
                <X size={20} aria-hidden="true" />
              </Dialog.Close>
            </div>
            <nav aria-label="Navigation principale">
              {LIENS.map(({ href, libelle }) => (
                <Link key={href} href={href} onClick={fermer} aria-current={estActif(href) ? "page" : undefined}>
                  {libelle}
                  <ArrowRight size={20} aria-hidden="true" />
                </Link>
              ))}
            </nav>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
