import { criar } from "./app.js";
import { abrirRedis } from "./loja.js";

const porta = Number(process.env.PORT || 3000);
const pasta = process.env.DATA_DIR || "./data";
const loja = process.env.REDIS_URL ? await abrirRedis(process.env.REDIS_URL, pasta) : undefined;
criar({
  pasta,
  loja,
  admin: process.env.ADMIN_TOKEN || "",
  proxy: process.env.TRUST_PROXY === "1"
}).listen(porta, "0.0.0.0", () => console.log("Servidor-Semiutil na porta " + porta));
