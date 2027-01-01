// Só roda quando há um Redis de teste: TEST_REDIS_URL=redis://127.0.0.1:6379 npm test
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { criar } from "./app.js";

const url = process.env.TEST_REDIS_URL;

test("Redis: copia os arquivos e mantém os dados após reiniciar", { skip: !url }, async () => {
  const { abrirRedis } = await import("./redis.js");
  const pasta = mkdtempSync(join(tmpdir(), "semi-"));
  const prefixo = `teste-${Date.now()}:`;
  writeFileSync(join(pasta, "ranking.json"), JSON.stringify([{ id: "a".repeat(16), apelido: "Antigo", xp: 0 }]));

  async function ligar() {
    const redis = await abrirRedis(url, pasta, prefixo);
    const s = criar({ pasta, redis });
    await new Promise((ok) => s.listen(0, "127.0.0.1", ok));
    const base = `http://127.0.0.1:${s.address().port}`;
    const cadastrar = async (apelido) => (await fetch(`${base}/jogadores`, { method: "POST", body: JSON.stringify({ apelido }) })).status;
    return { cadastrar, fim: async () => { await new Promise((ok) => s.close(ok)); await redis.fechar(); } };
  }

  let s = await ligar();
  assert.equal(await s.cadastrar("antigo"), 409);
  assert.equal(await s.cadastrar("Nova"), 201);
  await s.fim();

  writeFileSync(join(pasta, "ranking.json"), "[]");
  s = await ligar();
  assert.equal(await s.cadastrar("nova"), 409);
  await s.fim();
});
