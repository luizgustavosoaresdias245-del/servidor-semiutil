import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { criar } from "./app.js";

let relogio = Date.parse("2026-12-30T15:00:00Z");
const pasta = mkdtempSync(join(tmpdir(), "semi-"));
const admin = "segredo-de-teste-123";

async function ligar() {
  const s = criar({ pasta, admin, agora: () => relogio });
  await new Promise((ok) => s.listen(0, "127.0.0.1", ok));
  const chamar = async (metodo, rota, corpo, token) => {
    const r = await fetch(`http://127.0.0.1:${s.address().port}${rota}`, {
      method: metodo,
      headers: token ? { authorization: `Bearer ${token}` } : {},
      body: corpo === undefined ? undefined : typeof corpo === "string" ? corpo : JSON.stringify(corpo)
    });
    return [r.status, await r.json()];
  };
  return { chamar, fim: () => new Promise((ok) => s.close(ok)) };
}

test("cadastro, pontos, ranking, persistência, semana nova e apagar", async () => {
  let s = await ligar();
  const [c, ana] = await s.chamar("POST", "/jogadores", { apelido: "Ana" });
  assert.equal(c, 201);
  assert.equal((await s.chamar("POST", "/jogadores", { apelido: "ana" }))[0], 409);
  assert.equal((await s.chamar("POST", "/jogadores", { apelido: "<x>" }))[0], 400);
  assert.equal((await s.chamar("POST", "/jogadores", "{"))[0], 400);
  assert.equal((await s.chamar("PUT", "/pontos", { xp: 10 }))[0], 401);
  assert.equal((await s.chamar("PUT", "/pontos", { xp: 999999 }, ana.token))[0], 400);
  await s.chamar("PUT", "/pontos", { xp: 120 }, ana.token);
  assert.equal((await s.chamar("PUT", "/pontos", { xp: 50 }, ana.token))[1].xp, 120);
  const [, bia] = await s.chamar("POST", "/jogadores", { apelido: "Bia" });
  await s.chamar("PUT", "/pontos", { xp: 300 }, bia.token);
  await s.fim();

  s = await ligar();
  const [, r] = await s.chamar("GET", "/ranking");
  assert.deepEqual(r.ranking.map((j) => j.apelido), ["Bia", "Ana"]);
  assert.ok(!JSON.stringify(r).includes("token"));
  assert.equal((await s.chamar("DELETE", `/admin/jogadores/${bia.id}`, undefined, "errado"))[0], 404);
  assert.equal((await s.chamar("DELETE", `/admin/jogadores/${bia.id}`, undefined, admin))[1].apagados, 1);
  relogio += 7 * 86400000;
  assert.deepEqual((await s.chamar("GET", "/ranking"))[1].ranking, []);
  assert.equal((await s.chamar("DELETE", "/eu", undefined, ana.token))[0], 200);
  assert.equal((await s.chamar("GET", "/avisos"))[1].avisos.length, 1);
  relogio = Date.parse("2027-05-01T15:00:00Z");
  assert.equal((await s.chamar("GET", "/avisos"))[1].avisos.length, 0);
  await s.fim();
});

test("dono publica e apaga avisos", async () => {
  const s = await ligar();
  assert.equal((await s.chamar("GET", "/admin/resumo", undefined, "errado"))[0], 404);
  assert.equal((await s.chamar("POST", "/admin/avisos", { titulo: "a", texto: "b" }))[0], 404);
  assert.equal((await s.chamar("POST", "/admin/avisos", { titulo: "", texto: "b" }, admin))[0], 400);
  const [c, a] = await s.chamar("POST", "/admin/avisos", { titulo: "Oi", texto: "Novidade", dias: 1 }, admin);
  assert.equal(c, 201);
  assert.equal((await s.chamar("GET", "/avisos"))[1].avisos[0].titulo, "Oi");
  await s.chamar("DELETE", `/admin/avisos/${a.id}`, undefined, admin);
  assert.equal((await s.chamar("GET", "/admin/resumo", undefined, admin))[1].publicados.length, 0);
  await s.fim();
});

test("banimento bloqueia XP, remove do ranking e permite desbanir", async () => {
  const s = await ligar();
  const [cadastro, player] = await s.chamar("POST", "/jogadores", { apelido: "PlayerBan" });
  assert.equal(cadastro, 201);
  await s.chamar("PUT", "/pontos", { xp: 90 }, player.token);

  assert.equal((await s.chamar("POST", `/admin/jogadores/${player.id}/banimento`, { motivo: "Uso de ferramenta não autorizada" }, "token-errado"))[0], 404);
  assert.equal((await s.chamar("POST", `/admin/jogadores/${player.id}/banimento`, { motivo: "" }, admin))[0], 400);

  const [banStatus, ban] = await s.chamar("POST", `/admin/jogadores/${player.id}/banimento`, { motivo: "Uso de ferramenta não autorizada" }, admin);
  assert.equal(banStatus, 200);
  assert.equal(ban.banido, true);
  assert.equal((await s.chamar("POST", `/admin/jogadores/${player.id}/banimento`, { motivo: "duplicado" }, admin))[0], 409);
  assert.equal((await s.chamar("PUT", "/pontos", { xp: 100 }, player.token))[0], 403);
  assert.deepEqual((await s.chamar("GET", "/eu/status", undefined, player.token))[1].banimento.motivo, "Uso de ferramenta não autorizada");
  assert.equal((await s.chamar("GET", "/ranking"))[1].ranking.some((j) => j.id === player.id), false);

  const [, lista] = await s.chamar("GET", "/admin/jogadores", undefined, admin);
  assert.equal(lista.jogadores.find((j) => j.id === player.id).banimento.motivo, "Uso de ferramenta não autorizada");
  const [, historico] = await s.chamar("GET", "/admin/moderacao", undefined, admin);
  assert.equal(historico.historico[0].acao, "banimento");

  const [desbanStatus, desban] = await s.chamar("DELETE", `/admin/jogadores/${player.id}/banimento`, undefined, admin);
  assert.equal(desbanStatus, 200);
  assert.equal(desban.desbanido, true);
  assert.equal((await s.chamar("PUT", "/pontos", { xp: 100 }, player.token))[0], 200);
  assert.equal((await s.chamar("GET", "/ranking"))[1].ranking.some((j) => j.id === player.id), true);
  await s.fim();
});
