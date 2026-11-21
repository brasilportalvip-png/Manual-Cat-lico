// Depois do "vite build": guarda o index.html como modelo do servidor.
// Na Vercel, o arquivo sai de dist/ — senão o CDN entregaria "/" direto,
// sem título por página, dados estruturados nem conteúdo para o Google.
// Fora da Vercel (ex.: Capacitor), dist/index.html continua no lugar.
import fs from "node:fs";

fs.mkdirSync("server-build", { recursive: true });
fs.copyFileSync("dist/index.html", "server-build/app.html");
if (process.env.VERCEL) {
  fs.rmSync("dist/index.html");
  console.log("[build] modelo movido para server-build/app.html (Vercel)");
} else {
  console.log("[build] modelo copiado para server-build/app.html");
}
