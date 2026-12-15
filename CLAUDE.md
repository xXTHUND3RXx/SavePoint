# CLAUDE.md

Guia para trabalhar neste repositório.

## Projeto

SavePoint: aplicação para jogadores organizarem a biblioteca de jogos, acompanharem o progresso e controlarem o que ainda querem jogar.

- `backend/`: API REST em Node.js + TypeScript + Express 5, testes com Jest. **Implementado.**
- `mcp/savepoint-mcp-server/`: servidor MCP (stdio) que chama a API do backend. **Implementado.** Registrado em `.mcp.json` na raiz.
- `frontend/`: interface web em React + Vite + TypeScript, testes com Vitest + Testing Library. **Implementado.**

## MCP — `mcp/savepoint-mcp-server/`

- Duas ferramentas: `listar_jogos` (filtros `status`/`platform`) e `atualizar_status_jogo` (`id` + `status`). Só usam `GET /games` e `PATCH /games/:id/status`.
- Não acessa o arquivo JSON direto: depende do backend rodando em `http://localhost:3333` (`SAVEPOINT_API_URL` muda a porta; só aceita HTTP local).
- Projeto independente do `backend/`: tem `package.json` e `node_modules` próprios. Compilar com `npm run mcp:build` na raiz (gera `build/`, ignorado pelo git).
- Se mudar o contrato da API (rotas, status, formato `{ data, total }`), atualize `src/index.ts` do MCP.

## Frontend — `frontend/`

- `npm run dev` (porta 5173; na raiz: `npm run dev:frontend`). Precisa do backend rodando.
- O backend não tem CORS: o navegador chama `/api/...` e o proxy do Vite repassa para `http://localhost:3333` (`SAVEPOINT_API_URL` muda o destino).
- `src/types.ts` espelha o contrato da API; `src/api/games.ts` é o único lugar que faz `fetch` (`createGamesApi`, erros viram `ApiError`).
- `App` recebe `api` por prop: os testes injetam uma API falsa, nunca chamam o backend real.
- O botão "Entrar com a Steam" é um link para `/api/auth/steam` (login OpenID, ver "Importação da Steam"). Ao voltar, o backend redireciona para `/?steam=ok&imported=..` ou `/?steam=error&message=..`; `SteamImport` lê isso, mostra o resumo e limpa a URL.
- `npm run typecheck`, `npm test` e `npm run build` devem passar. `npm test` na raiz roda backend e frontend.

## Deploy (Vercel)

- Frontend estático (`frontend/dist`, servido pela CDN da Vercel) + uma função serverless `api/index.ts` que reaproveita o mesmo app Express (`createDefaultApp`, em `backend/src/create-default-app.ts`). `vercel.json` define install/build/output e o rewrite `/api/(.*)` → `/api` (o Express enxerga a URL original, com `/api`).
- **A Vercel não tem disco persistente**: exige `DATABASE_URL` (Postgres, ex.: Neon via Marketplace; `POSTGRES_URL` também é aceita). `PostgresGameRepository` cria a tabela `games` na primeira consulta. Sem `DATABASE_URL`, `createDefaultApp` usa o `JsonFileGameRepository` (dev e Railway).
- A função **falha fechada**: sem `DATABASE_URL`, ou sem `ACCESS_PASSWORD` e sem `OPEN_ACCESS=true`, responde 500 com a explicação, em vez de subir aberta ou perder dados.
- `APP_URL` cai para `https://$VERCEL_PROJECT_PRODUCTION_URL` quando não definida.
- Como o frontend estático é público, a senha só protege a API (o navegador abre o diálogo de senha na primeira chamada a `/api`).
- Os testes do `PostgresGameRepository` usam PGlite (Postgres real em memória), que exige `--experimental-vm-modules`; por isso os scripts `test*` do backend chamam o Jest via `node --experimental-vm-modules`.
- O `tsconfig.json` da raiz só existe para tipar `api/`: `npx --prefix backend tsc -p tsconfig.json`.

## Deploy (Railway)

- **Um único serviço**: `npm run build` (raiz) instala e compila backend e frontend; `npm start` sobe o backend, que serve também `frontend/dist` na raiz. Config em `railway.json` (healthcheck em `/health`).
- As rotas existem na raiz (`/games`, usado por MCP/curl) **e** sob `/api` (`/api/games`, usado pelo frontend). Em dev o proxy do Vite tira o `/api`; em produção o Express atende direto.
- **Senha de acesso**: `ACCESS_PASSWORD` ativa HTTP Basic em tudo, menos `/health` e `/api/health`. Em produção (`NODE_ENV=production` ou `RAILWAY_ENVIRONMENT` definido) o servidor **não sobe sem ela**, a menos que `OPEN_ACCESS=true` (abertura deliberada, ex.: demonstração; o servidor avisa no log, e se `ACCESS_PASSWORD` também existir a senha vale). O app não tem contas de usuário: a senha é a única proteção, e com `OPEN_ACCESS` qualquer pessoa com o link altera a biblioteca (e cada login Steam importa para a mesma lista).
- Variáveis em produção: `ACCESS_PASSWORD`, `APP_URL` (endereço público; o login da Steam volta para ele), `DATA_FILE` num volume persistente (ex.: `/data/games.json`), mais `IGDB_*` e `STEAM_API_KEY`.
- Sem disco persistente o `games.json` some a cada deploy.

## Comandos

Rodar a partir de `backend/` (ou `npm test` na raiz, que delega para o backend):

```bash
npm run dev               # servidor com recarga automática (tsx), porta 3333
npm test                  # todos os testes
npm run test:unit         # tests/unit
npm run test:integration  # tests/integration
npm run test:coverage
npm run typecheck         # tsc em src/ e tests/
npm run build && npm start
```

Antes de considerar uma mudança pronta: `npm run typecheck` e `npm test` devem passar.

## Arquitetura (MVC) — `backend/src/`

Fluxo de uma requisição: `routes → controller → validator → service → repository`, e a resposta sai por `views`.

| Pasta          | Papel |
| -------------- | ----- |
| `models/`      | **Model**: tipo `Game`, `GameStatus`, rótulos em português, `GameFilters`. |
| `repositories/`| **Model (persistência)**: interface `GameRepository` + `InMemoryGameRepository` (testes) + `JsonFileGameRepository` (produção, grava em `data/games.json`). |
| `views/`       | **View**: `GameView` monta o JSON de resposta (`{ data }` / `{ data, total }`) e adiciona `statusLabel`. |
| `controllers/` | **Controller**: lê `req`, chama validator e service, responde via `GameView`. Sem regra de negócio. |
| `validators/`  | Converte e valida `body`/`query`/`params`; lança `ValidationError` com lista de `details`. |
| `services/`    | Regras de negócio (`GameService`) e integração externa (`IgdbService`, implementa `CoverProvider`). |
| `routes/`      | Liga URLs aos métodos do controller. |
| `middlewares/` | `errorHandler` (converte erros em JSON) e `notFoundHandler`. |
| `errors/`      | `AppError`, `ValidationError` (400), `NotFoundError` (404). |
| `config/`      | Leitura do `.env` (`process.loadEnvFile`, nativo do Node) e das variáveis de ambiente. |
| `app.ts`       | `createApp(deps)`: monta o Express recebendo repositório e provedor de capas por injeção. |
| `server.ts`    | Ponto de entrada: escolhe as implementações reais e sobe o servidor. |

### Convenções

- Dependências são injetadas por construtor; nada de `new` de infraestrutura dentro de services/controllers. Os testes trocam repositório e IGDB por fakes via `createApp`.
- Express 5 repassa rejeições de handlers `async` ao `errorHandler`; não use `try/catch` nos controllers só para chamar `next`.
- Erros esperados: lance uma subclasse de `AppError`. Formato da resposta: `{ error: { message, details? } }`.
- Mensagens para o usuário (erros, rótulos) em **português**. Nomes de campos e valores de status seguem o contrato abaixo (em inglês).
- Repositórios devolvem cópias dos objetos; nunca exponha a referência interna.
- Módulos CommonJS com `module: nodenext`: imports relativos **sem** extensão.

## Domínio

```ts
interface Game {
  id: number;          // gerado pelo SavePoint
  externalId: number;  // id do jogo na IGDB
  title: string;
  genre: string;
  platform: string;
  status: GameStatus;  // 'BACKLOG' | 'PLAYING' | 'PAUSED' | 'COMPLETED'
  hoursPlayed: number; // >= 0
  lastPlayedAt: string | null; // ISO 8601; null = nunca jogou / não se sabe
  coverUrl: string;    // '' quando não há capa
}
```

- `BACKLOG` = ainda não começou · `PLAYING` = está jogando · `PAUSED` = já jogou, mas parou · `COMPLETED` = concluído.
- No cadastro, `status` padrão é `BACKLOG`, `hoursPlayed` padrão é `0` e `lastPlayedAt` padrão é `null` (aceita data ISO, normalizada com `toISOString`).
- Jogos salvos antes de `lastPlayedAt` existir são lidos com `lastPlayedAt: null`.
- Se `coverUrl` não vier no cadastro, o `GameService` busca na IGDB pelo `externalId`. **Falha da IGDB não impede o cadastro**: o jogo é salvo com `coverUrl: ''` e um aviso vai para o log.
- Filtro por `platform` ignora maiúsculas/minúsculas; filtros `status` e `platform` podem ser combinados.

## Endpoints

| Método  | Rota                | Sucesso |
| ------- | ------------------- | ------- |
| `POST`  | `/games`            | 201 `{ data: Game }` |
| `GET`   | `/games?status=&platform=` | 200 `{ data: Game[], total }` |
| `PATCH` | `/games/:id/status` | 200 `{ data: Game }` (404 se não existir) |
| `GET`   | `/auth/steam`       | 302 para o login da Steam |
| `GET`   | `/auth/steam/callback` | 302 para o frontend com o resumo na URL |
| `POST`  | `/games/import/steam` | 200 `{ data: { imported, updated, unchanged, skipped } }` |
| `GET`   | `/health`           | 200 `{ status: 'ok' }` |

## Importação da Steam

- **Fluxo principal: login com a Steam (OpenID 2.0).** O frontend tem um único botão que navega para `/api/auth/steam` → o backend redireciona para a Steam → a Steam volta em `/api/auth/steam/callback` → `SteamAuthService.verify` confirma a assinatura com a própria Steam (`check_authentication`), valida `return_to`/`op_endpoint`/`claimed_id` e extrai o SteamID → `SteamImportService` importa → redirect para `APP_URL` com o resumo na URL (erros também, via `message`).
- `APP_URL` (padrão `http://localhost:5173`) é o endereço do frontend; o retorno da Steam passa pelo proxy do Vite (`/api`). Em produção, ajuste `APP_URL` para o endereço público.
- O login não usa a chave da Steam: a chave serve só para ler a biblioteca. Sem `STEAM_API_KEY`/IGDB, `/auth/steam` volta ao frontend com mensagem de erro.
- `POST /games/import/steam` continua existindo como API direta (sem login), mas o frontend não a usa.
- `POST /games/import/steam` com `{ steamId }`: aceita SteamID64, nome da URL personalizada ou link do perfil. Erros: 400 (formato), 404 (perfil não existe), 422 (nenhum jogo visível: perfil privado), 502 (Steam fora), 503 (sem configuração).
- Exige `STEAM_API_KEY` **e** as credenciais da IGDB; sem as duas, `server.ts` não injeta `steamImportService` e a rota responde 503.
- `SteamService` (implementa `SteamLibraryProvider`) lê a biblioteca; `IgdbService` (implementa também `GameCatalog`) converte appid da Steam em `externalId`/gênero/capa via `external_games`. `SteamImportService` orquestra.
- Regras: plataforma `PC (Steam)`; horas = minutos/60 (1 casa); `lastPlayedAt` vem de `rtime_last_played`. Status inicial: `PLAYING` se jogou nos últimos `RECENTLY_PLAYED_DAYS` (30) dias; `PAUSED` se já jogou mas faz mais tempo (ou a Steam não informa a data); `BACKLOG` se nunca jogou. Jogo já existente (mesmo `externalId`) só tem horas e `lastPlayedAt` atualizados: o status do jogador nunca é sobrescrito. Jogos que a IGDB não reconhece vão em `skipped`.
- A consulta `external_game_source = 1` da IGDB só foi testada com fetch falso; confirme com credenciais reais.
- Os testes usam `FakeSteamLibraryProvider` e `FakeGameCatalog`; nunca chamam a Steam real.

## IGDB

- Autenticação via Twitch (client credentials): `IGDB_CLIENT_ID` e `IGDB_CLIENT_SECRET` no `backend/.env` (modelo em `.env.example`).
- Sem credenciais, `server.ts` usa `NoCoverProvider` (sem capas) e a API funciona normalmente.
- `IgdbService` guarda o token até 1 min antes de expirar e o descarta ao receber 401.
- URL da capa: `https://images.igdb.com/igdb/image/upload/t_cover_big/{image_id}.jpg`.
- Os testes **nunca** chamam a IGDB real: use `FakeCoverProvider` ou um `fetch` falso.

## Testes — `backend/tests/`

- `unit/`: validators, services, repositórios (o de arquivo JSON usa pasta temporária).
- `integration/`: rotas HTTP com `supertest` sobre `createApp` + `InMemoryGameRepository` + `FakeCoverProvider`.
- `helpers/fakes.ts`: `FakeCoverProvider`, `makeGame`, `makeGamePayload`, `silentLogger`.
- Nomes de testes em português, descrevendo o comportamento.
- Toda funcionalidade nova precisa de teste unitário e, se mexer em rota, de teste de integração.

## Armazenamento

Por enquanto não há banco de dados. `JsonFileGameRepository` carrega o arquivo uma vez, mantém em memória e regrava o arquivo inteiro a cada alteração (escritas enfileiradas). O arquivo `backend/data/*.json` está no `.gitignore`. Para migrar para banco, crie outra implementação de `GameRepository` e troque em `server.ts`.

## Commits

- Mensagens em **português** seguindo Conventional Commits: `tipo(escopo): descrição no imperativo, minúscula, sem ponto final`.
- Tipos: `feat`, `fix`, `docs`, `test`, `refactor`, `chore`, `build`, `ci`. Escopos usados: `backend`, `frontend`, `mcp`, `skills`.
- Corpo opcional, explicando o quê e o porquê. Um commit por assunto: separe código de cada pacote e documentação.
- Só faça commit quando o usuário pedir; antes, `typecheck` e `npm test` devem passar.

## Versões

- Node >= 20.12 (usa `process.loadEnvFile`).
- TypeScript fixado em `~6.0`: o `ts-jest` 29 ainda não suporta TypeScript 7. Não atualize sem checar o `peerDependencies` do `ts-jest`.
