# Servidor-Semiútil

Ranking semanal e avisos do Xbox Player. Node 20+.

## Rodar

    npm test
    npm start

## Rotas

| Rota | Corpo | Faz |
|---|---|---|
| `GET /avisos` | - | avisos de `avisos.json` que ainda não venceram |
| `GET /ranking` | - | os 50 primeiros da semana |
| `POST /jogadores` | `{"apelido":"Ana"}` | devolve um `token` (guardar no app) |
| `PUT /pontos` | `{"xp":120}` | XP da semana (só aumenta, máximo 2000) |
| `DELETE /eu` | - | apaga o jogador |
| `DELETE /admin/jogadores/:id` | - | modera, usando `ADMIN_TOKEN` |
| `GET /admin/resumo` | - | totais e avisos publicados (dono) |
| `POST /admin/avisos` | `titulo`, `texto`, `dias` | publica um aviso (dono) |
| `DELETE /admin/avisos/:id` | - | apaga um aviso (dono) |
| `GET /health` | - | diz se está no ar |
| `GET /admin/jogadores` | - | jogadores e banidos (dono) |
| `POST /admin/jogadores/:id/banir` | - | apaga e bloqueia o apelido (dono) |
| `DELETE /admin/banidos/:id` | - | desbane (dono) |

Token vai em `Authorization: Bearer <token>`.

## Railway

1. New Project → Deploy from GitHub repo.
2. Crie um **Volume** em `/data` e defina `DATA_DIR=/data`. Sem isso, o ranking é apagado a cada deploy.
3. Defina `TRUST_PROXY=1` e um `ADMIN_TOKEN` longo (16+ caracteres).
4. Gere o domínio em Settings → Networking.

Com `REDIS_URL` definido (no Railway: `${{Redis.REDIS_URL}}`), os dados ficam no Redis. Na primeira vez, o que estava em `DATA_DIR` é copiado para lá.

Use uma única instância.

## Avisos

Edite `avisos.json`: `id`, `titulo`, `texto` e `ate` (data final, opcional).

## Limite importante

O XP é calculado no celular, então o ranking pode ser burlado. Serve para diversão, não para prêmios. O app ainda não conversa com este servidor.
