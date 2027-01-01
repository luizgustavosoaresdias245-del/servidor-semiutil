// Guarda o ranking e os avisos no Redis (quando REDIS_URL está definido).
import { createClient } from "redis";
import { readFileSync } from "node:fs";
import { join } from "node:path";

export async function abrirRedis(url, pasta, prefixo = "semiutil:") {
  // Sem fila offline: se o Redis cair, o pedido falha em vez de ficar parado.
  const cliente = createClient({ url, disableOfflineQueue: true });
  cliente.on("error", (e) => console.error("Redis:", e.message));
  await cliente.connect();

  const gravar = (nome, valor) => cliente.set(prefixo + nome, JSON.stringify(valor));

  // Na primeira vez, copia o que já estava salvo em arquivo.
  async function ler(nome, arquivo) {
    const salvo = await cliente.get(prefixo + nome);
    if (salvo !== null) return JSON.parse(salvo);
    let antigo;
    try { antigo = JSON.parse(readFileSync(join(pasta, arquivo), "utf8")); }
    catch (e) { if (e.code !== "ENOENT") throw e; return []; }
    await gravar(nome, antigo);
    return antigo;
  }

  return {
    jogadores: await ler("jogadores", "ranking.json"),
    publicados: await ler("avisos", "avisos.json"),
    gravar,
    fechar: () => cliente.close()
  };
}
