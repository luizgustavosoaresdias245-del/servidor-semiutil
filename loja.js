// Guarda os dados no Redis. Sem REDIS_URL, o app usa arquivos em DATA_DIR.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "redis";

const NOMES = ["ranking", "avisos", "banidos"];

export async function abrirRedis(url, pasta) {
  // Com o Redis fora, o pedido falha na hora em vez de ficar esperando.
  const cliente = createClient({ url, disableOfflineQueue: true });
  cliente.on("error", (e) => console.error("Redis:", e.message));
  await cliente.connect();

  const inicial = {};
  for (const nome of NOMES) {
    let texto = await cliente.get("semi:" + nome);
    if (texto === null) {
      // Primeira vez: traz o que já estava no arquivo.
      try { texto = readFileSync(join(pasta, nome + ".json"), "utf8"); }
      catch (e) { if (e.code !== "ENOENT") throw e; }
      if (texto !== null) await cliente.set("semi:" + nome, texto);
    }
    if (texto !== null) inicial[nome] = JSON.parse(texto);
  }

  return {
    inicial,
    gravar: (nome, dados) => cliente.set("semi:" + nome, JSON.stringify(dados)),
    fechar: () => cliente.close()
  };
}
