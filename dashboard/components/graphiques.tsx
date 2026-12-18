"use client";

import { decimal } from "@/lib/euros";
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export type Point = {
  nom: string;
  detail: string;
  a: string;
  b: string;
};

type Mode = "equilibre" | "budget";

/** Une couleur par série, jamais par section : la légende suffit à lire. */
const SERIES: Record<Mode, [[string, string], [string, string]]> = {
  equilibre: [["Recettes", "var(--vert)"], ["Dépenses", "var(--accent)"]],
  budget: [["Prévu", "var(--trait-fort)"], ["Réalisé", "var(--accent)"]],
};

const compact = new Intl.NumberFormat("fr-FR", {
  notation: "compact",
  maximumFractionDigits: 1,
});

/** Montant court pour les étiquettes et les graduations : jamais coupé entre
 *  le nombre et l'unité, même sur un axe étroit. */
const montantCourt = (valeur: number) =>
  `${compact.format(valeur)}\u00a0€`.replace(/\s/g, "\u00a0");

export function Graphique({ points, mode }: { points: Point[]; mode: Mode }) {
  const [[a, couleurA], [b, couleurB]] = SERIES[mode];
  // Seule la géométrie des barres utilise des nombres flottants.
  const data = points.map((p) => ({
    ...p,
    x: Number(p.a) / 100,
    y: Number(p.b) / 100,
  }));
  const resume = points
    .map((p) => `${p.detail} : ${a.toLowerCase()} ${decimal(p.a)} €, ${b.toLowerCase()} ${decimal(p.b)} €`)
    .join(" ; ");
  const axe = {
    tick: { fill: "var(--texte-doux)", fontSize: 14 },
    axisLine: false as const,
    tickLine: false as const,
    tickMargin: 8,
  };
  const etiquette = {
    position: "top" as const,
    offset: 8,
    fill: "var(--ink)",
    fontSize: 14,
    fontWeight: 500,
    formatter: (v: unknown) => (Number(v) ? montantCourt(Number(v)) : ""),
  };

  return (
    <figure className="min-w-0">
      <figcaption className="sr-only">Graphique en barres. {resume}.</figcaption>
      <ul className="graph-legende">
        {SERIES[mode].map(([libelle, couleur]) => (
          <li key={libelle}>
            <i className="pastille" style={{ background: couleur }} aria-hidden="true" />
            {libelle}
          </li>
        ))}
      </ul>
      <ResponsiveContainer width="100%" height={280}>
        <BarChart data={data} barCategoryGap="22%" barGap={6} margin={{ top: 28, right: 0, left: 0, bottom: 0 }}>
          <CartesianGrid stroke="var(--trait)" vertical={false} />
          <XAxis {...axe} dataKey="nom" interval={0} />
          <YAxis {...axe} width={78} tickCount={4} tickFormatter={montantCourt} />
          <Tooltip
            cursor={{ fill: "var(--surface)", fillOpacity: 0.6 }}
            wrapperStyle={{ outline: "none", zIndex: 5 }}
            content={({ active, payload }) => {
              const p = payload?.[0]?.payload as Point | undefined;
              return active && p ? (
                <div className="graph-tooltip">
                  <p className="mb-1 font-medium">{p.detail}</p>
                  <ul>
                    {[[a, couleurA, p.a], [b, couleurB, p.b]].map(([libelle, couleur, centimes]) => (
                      <li key={libelle}>
                        <span><i className="pastille" style={{ background: couleur }} aria-hidden="true" />{libelle}</span>
                        <span className="chiffre font-medium">{decimal(centimes)}&nbsp;€</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null;
            }}
          />
          <Bar dataKey="x" name={a} fill={couleurA} maxBarSize={72} radius={[4, 4, 0, 0]} isAnimationActive={false}>
            <LabelList dataKey="x" {...etiquette} />
          </Bar>
          <Bar dataKey="y" name={b} fill={couleurB} maxBarSize={72} radius={[4, 4, 0, 0]} isAnimationActive={false}>
            <LabelList dataKey="y" {...etiquette} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </figure>
  );
}
