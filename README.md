# Servidor-Semiútil

Ranking semanal, avisos e moderação do Xbox Player. Node 20+, sem dependências.

## Rodar

    npm test
    npm start

## Rotas públicas

| Rota | Corpo | Faz |
|---|---|---|
| `GET /avisos` | - | avisos ainda válidos |
| `GET /ranking` | - | até 50 jogadores ativos e não banidos |
| `POST /jogadores` | `{"apelido":"Ana"}` | cria perfil do ranking e devolve token |
| `PUT /pontos` | `{"xp":120}` | atualiza XP semanal (máximo 2000) |
| `GET /eu/status` | - | estado da conta do ranking, com token de jogador |
| `DELETE /eu` | - | apaga o próprio perfil do ranking |
| `GET /health` | - | verifica disponibilidade |

## Rotas administrativas

Todas exigem `Authorization: Bearer <ADMIN_TOKEN>`.

| Rota | Corpo | Faz |
|---|---|---|
| `GET /admin/resumo` | - | totais, avisos e contagem de banidos |
| `GET /admin/jogadores` | - | lista jogadores e estado de moderação, sem tokens |
| `GET /admin/moderacao` | - | histórico recente de banimentos e desbanimentos |
| `POST /admin/jogadores/:id/banimento` | `{"motivo":"motivo da punição"}` | bane um perfil do ranking |
| `DELETE /admin/jogadores/:id/banimento` | - | desbane um perfil |
| `DELETE /admin/jogadores/:id` | - | exclui permanentemente o perfil do ranking |
| `POST /admin/avisos` | `{"titulo":"...","texto":"...","dias":7}` | publica aviso |
| `DELETE /admin/avisos/:id` | - | remove aviso |

O banimento impede o envio de XP, retira o perfil do ranking público e faz `GET /eu/status` retornar `banido: true`. O registro e o histórico são persistidos no diretório de dados. Desbanir restaura a participação do perfil; o XP anterior é preservado.

## Owner Tools 1.2

O painel de referência v1.2 está em [owner-tools/painel.html](owner-tools/painel.html). Inclui lista de jogadores, confirmação explícita de banimento permanente do ranking, reversão administrativa e histórico de moderação. A ação não altera o aparelho, IMEI, conta Microsoft nem acesso ao Xbox.

O APK enviado é compilado e contém o HTML dentro de `assets/painel.html`. Atualizar o arquivo no repositório **não altera o APK instalado**: é necessário integrar esse HTML no projeto Android original e reconstruir o APK. O projeto Android-fonte não foi fornecido.

## Segurança e limites

- O admin token nunca deve ser publicado, incluído no APK distribuído ou salvo em repositório. O painel de referência não persiste o campo de senha no `localStorage`.
- Use HTTPS e mantenha `ADMIN_TOKEN` com pelo menos 16 caracteres. Se um token já foi embutido em APK público ou compartilhado, troque-o.
- O banimento implementado aqui se aplica ao perfil de ranking criado por `POST /jogadores`, que tem ID e token próprios. Este servidor ainda não recebe um identificador autenticado da conta XP Benefits Pass, então não bloqueia a conta XP inteira nem o IMEI/aparelho.
- O XP continua sendo calculado no cliente e pode ser adulterado. O ranking é recreativo, não deve determinar prêmios.

## Railway

1. Deploy from GitHub repo.
2. Crie um Volume em `/data` e defina `DATA_DIR=/data` para persistir ranking, avisos e histórico de moderação.
3. Defina `TRUST_PROXY=1` e um `ADMIN_TOKEN` forte (16+ caracteres).
4. Gere o domínio em Settings → Networking.

Use uma única instância, conforme o desenho atual de armazenamento em arquivo.
