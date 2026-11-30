// Sert le build de production (`next build`) sur plusieurs adresses précises.
//
// `next start -H` n'accepte qu'un hôte. Pour écouter sur la boucle locale ET
// sur une adresse privée (Tailscale) sans jamais ouvrir 0.0.0.0, on garde un
// seul processus Next et on lui branche un serveur HTTP par adresse.
//
//   PORT=8797 BIND_HOSTS=127.0.0.1,100.122.34.33 node serve.mjs
//
// Aucune autre logique ici : tout le rendu reste celui de `next start`.
import { createServer } from "node:http";
import next from "next";

const port = Number.parseInt(process.env.PORT ?? "3000", 10);
const hosts = (process.env.BIND_HOSTS ?? "127.0.0.1")
  .split(",")
  .map((h) => h.trim())
  .filter(Boolean);

if (hosts.some((h) => h === "0.0.0.0" || h === "::")) {
  console.error("BIND_HOSTS : adresse joker refusée, donner des adresses précises.");
  process.exit(1);
}

const app = next({ dev: false, dir: import.meta.dirname, hostname: hosts[0], port });
const handle = app.getRequestHandler();

await app.prepare();
for (const host of hosts) {
  createServer((req, res) => handle(req, res))
    .on("error", (err) => {
      console.error(`Écoute impossible sur ${host}:${port} :`, err.message);
      process.exit(1);
    })
    .listen(port, host, () => console.log(`> Prêt sur http://${host}:${port}`));
}
