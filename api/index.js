// Função da Vercel: entrega o servidor Express (compilado por "npm run build")
// para todas as rotas que não são arquivos estáticos da pasta dist/.
import serverModule from "../server-build/server.cjs";

const app = serverModule.default ?? serverModule;

export default app;
