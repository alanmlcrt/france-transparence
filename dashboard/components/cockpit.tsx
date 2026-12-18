"use client";

import { useState, type ReactNode } from "react";
import {
  motion,
  MotionConfig,
  AnimatePresence,
  useReducedMotion,
} from "motion/react";
import { ChevronDown, Moon, Sun } from "lucide-react";

const transition = { duration: 0.24, ease: [0.23, 1, 0.32, 1] as const };

export function Cockpit({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user" transition={transition}>
      {children}
    </MotionConfig>
  );
}

export function Theme() {
  return (
    <button
      type="button"
      className="btn btn--icone"
      aria-label="Basculer entre modes clair et sombre"
      onClick={() => {
        const dark = document.documentElement.classList.toggle("dark");
        try {
          localStorage.setItem("ft-theme", dark ? "dark" : "light");
        } catch {}
      }}
    >
      <Moon size={18} aria-hidden="true" className="dark:hidden" />
      <Sun size={18} aria-hidden="true" className="hidden dark:block" />
    </button>
  );
}

export function Organismes({
  items,
}: {
  items: { id: number; nom: string; contenu: ReactNode }[];
}) {
  const [id, choisir] = useState(items[0].id);
  const actif = items.find((item) => item.id === id) ?? items[0];
  return (
    <div>
      {items.length > 1 && (
        <div className="segments mb-6" role="group" aria-label="Organisme">
          {items.map((item) => (
            <button
              type="button"
              key={item.id}
              aria-pressed={item === actif}
              onClick={() => choisir(item.id)}
            >
              {item === actif && (
                <motion.span layoutId="organisme" className="curseur" />
              )}
              {item.nom}
            </button>
          ))}
        </div>
      )}
      <div key={actif.id} className="space-y-6">
        {actif.contenu}
      </div>
    </div>
  );
}

export function Tiroir({
  titre,
  children,
}: {
  titre: string;
  children: ReactNode;
}) {
  const [ouvert, changer] = useState(false);
  const reduit = useReducedMotion();
  return (
    <div className="tiroir">
      <button type="button" aria-expanded={ouvert} onClick={() => changer(!ouvert)}>
        {titre}
        <ChevronDown size={18} aria-hidden="true" />
      </button>
      <AnimatePresence initial={false}>
        {ouvert && (
          <motion.div
            initial={{ height: 0 }}
            animate={{ height: "auto" }}
            exit={{ height: 0 }}
            transition={reduit ? { duration: 0 } : transition}
            className="overflow-hidden"
          >
            <div className="pb-6">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
