# SavePoint

> Quem tem muitos jogos em vários consoles e no computador acaba esquecendo quais já terminou, quais está jogando e quais ainda quer começar. O SavePoint junta tudo em uma lista só.

O SavePoint é uma biblioteca pessoal de jogos: você registra seus jogos, marca em que ponto está em cada um e encontra rapidinho o que jogar a seguir.

## O que já dá para fazer

- **Cadastrar jogos**: registrar nome, gênero, plataforma, horas jogadas e capa.
- **Listar jogos**: ver todos os jogos da biblioteca.
- **Atualizar o progresso**: marcar se o jogo ainda não foi começado, está sendo jogado ou foi concluído.
- **Filtrar jogos**: buscar por progresso ou por plataforma.

As capas dos jogos vêm automaticamente da [IGDB](https://www.igdb.com/), um grande catálogo público de jogos.

## Estrutura do projeto

```
SavePoint/
├── backend/          API (Node.js + TypeScript + Express)
│   ├── src/          código da aplicação
│   ├── tests/        testes automatizados (Jest)
│   └── data/         onde os jogos ficam salvos (arquivo JSON local)
├── mcp/
│   └── savepoint-mcp-server/   permite ao Claude consultar a biblioteca e atualizar o progresso
├── .mcp.json         registra o servidor MCP no Claude Code
└── frontend/         (em breve)
```

## Usar com o Claude (MCP)

O Claude Code pode consultar a biblioteca e atualizar o progresso dos jogos por conversa ("quais jogos de PC ainda não comecei?"). Veja o passo a passo em [`mcp/savepoint-mcp-server/README.md`](mcp/savepoint-mcp-server/README.md).

## Como rodar

Requisitos: [Node.js](https://nodejs.org/) 20.12 ou mais recente.

```bash
cd backend
npm install
cp .env.example .env   # opcional: preencha as chaves da IGDB para buscar capas
npm run dev            # API em http://localhost:3333
```

Sem as chaves da IGDB a API funciona normalmente, só não busca as capas sozinha.
Para obter as chaves, crie um app em <https://dev.twitch.tv/console/apps> (a IGDB usa login da Twitch).

Para importar a biblioteca da Steam, preencha também `STEAM_API_KEY` (gerada em <https://steamcommunity.com/dev/apikey>) e deixe os detalhes dos jogos do perfil como públicos. Na tela, o botão **Entrar com a Steam** faz o login e importa a biblioteca.

## Colocar no ar (Vercel)

O frontend vai como site estático e o backend como uma função da Vercel no mesmo domínio. Como a Vercel não guarda arquivos entre requisições, os jogos ficam num **PostgreSQL** (o repositório cria a tabela sozinho).

1. Suba o repositório no GitHub e, na [Vercel](https://vercel.com), faça **Add New → Project** e importe-o. Em *Framework Preset* deixe **Other**; o `vercel.json` já define instalação, build e saída.
2. Em **Storage** (ou Marketplace), crie um banco **Neon (Postgres)** e conecte-o ao projeto. A integração define `DATABASE_URL` (e `POSTGRES_URL`) sozinha.
3. Em **Settings → Environment Variables**, defina:

   | Variável | Valor |
   | --- | --- |
   | `OPEN_ACCESS` | `true` para deixar o app **aberto, sem senha** (ex.: demonstração para avaliadores). Ou use `ACCESS_PASSWORD` no lugar, com uma senha forte (o navegador pede ao abrir; o usuário pode ser qualquer um) |
   | `IGDB_CLIENT_ID`, `IGDB_CLIENT_SECRET` | chaves da IGDB |
   | `STEAM_API_KEY` | chave da Steam |
   | `APP_URL` | *(opcional)* seu domínio próprio; sem ela, usa o domínio `*.vercel.app` do projeto |

4. Faça o deploy. Depois confirme em `https://seu-projeto.vercel.app/api/health` (deve responder `{"status":"ok"}`).

A função se recusa a funcionar sem `DATABASE_URL`, e sem `ACCESS_PASSWORD` ou `OPEN_ACCESS=true`, e responde o motivo. O app não tem contas de usuário: com `OPEN_ACCESS=true` **qualquer pessoa com o link vê e altera a biblioteca** (e cada login com a Steam importa os jogos daquela conta para a mesma lista); com `ACCESS_PASSWORD`, a senha é a única proteção da API. Remova `OPEN_ACCESS` e defina a senha quando a demonstração acabar. A importação da Steam de uma biblioteca grande pode levar dezenas de segundos; o limite da função está em 60 s.

Para usar o banco localmente, preencha `DATABASE_URL` no `backend/.env`; vazio, os jogos ficam em `backend/data/games.json`.

## Colocar no ar (Railway)

O backend serve também o frontend compilado, então é um serviço só.

1. Suba o repositório no GitHub e, no [Railway](https://railway.com), crie um projeto com **Deploy from GitHub repo**. O `railway.json` já define o build (`npm run build`), o start (`npm start`) e o healthcheck (`/health`).
2. Em **Settings → Volumes**, crie um volume montado em `/data` (sem ele, os jogos somem a cada deploy).
3. Em **Variables**, defina:

   | Variável | Valor |
   | --- | --- |
   | `ACCESS_PASSWORD` | uma senha forte (o navegador pede ao abrir o app; o usuário pode ser qualquer um). Alternativa: `OPEN_ACCESS=true` para deixar aberto |
   | `DATA_FILE` | `/data/games.json` |
   | `APP_URL` | o endereço público, ex.: `https://savepoint-production.up.railway.app` |
   | `IGDB_CLIENT_ID`, `IGDB_CLIENT_SECRET` | chaves da IGDB |
   | `STEAM_API_KEY` | chave da Steam |

4. Em **Settings → Networking**, clique em **Generate Domain** e copie o endereço para `APP_URL` (faça um redeploy depois).

Em produção o servidor se recusa a subir sem `ACCESS_PASSWORD` (ou `OPEN_ACCESS=true`): o app não tem contas de usuário, a senha é a única proteção. Para testar localmente como produção: `npm run build` e, com `NODE_ENV=production` e `ACCESS_PASSWORD` definidos, `npm start`.

## Como rodar os testes

Da raiz do projeto:

```bash
npm test
```

Ou dentro de `backend/`:

| Comando                    | O que faz                               |
| -------------------------- | --------------------------------------- |
| `npm test`                 | roda todos os testes                    |
| `npm run test:unit`        | só os testes unitários                  |
| `npm run test:integration` | só os testes das rotas da API           |
| `npm run test:coverage`    | todos os testes com relatório de cobertura |
| `npm run typecheck`        | verifica os tipos do TypeScript         |

## API

| Método  | Rota                | Função                |
| ------- | ------------------- | --------------------- |
| `POST`  | `/games`            | Cadastrar jogo        |
| `GET`   | `/games`            | Listar jogos (aceita `?status=` e `?platform=`) |
| `PATCH` | `/games/:id/status` | Atualizar status      |
| `GET`   | `/auth/steam`       | Entrar com a Steam e importar a biblioteca (redireciona) |
| `POST`  | `/games/import/steam` | Importar a biblioteca da Steam (`{ "steamId": "..." }`) |

### Status de progresso

| Valor       | Significado        |
| ----------- | ------------------ |
| `BACKLOG`   | Ainda não começou  |
| `PLAYING`   | Está jogando       |
| `PAUSED`    | Já jogou, mas parou |
| `COMPLETED` | Jogo concluído     |

### Exemplos

Cadastrar um jogo (`externalId` é o id do jogo na IGDB; `status`, `hoursPlayed`, `lastPlayedAt` e `coverUrl` são opcionais):

```bash
curl -X POST http://localhost:3333/games \
  -H "Content-Type: application/json" \
  -d '{"externalId": 1942, "title": "The Witcher 3: Wild Hunt", "genre": "RPG", "platform": "PC"}'
```

```json
{
  "data": {
    "id": 1,
    "externalId": 1942,
    "title": "The Witcher 3: Wild Hunt",
    "genre": "RPG",
    "platform": "PC",
    "status": "BACKLOG",
    "hoursPlayed": 0,
    "lastPlayedAt": null,
    "coverUrl": "https://images.igdb.com/igdb/image/upload/t_cover_big/....jpg",
    "statusLabel": "Ainda não começou"
  }
}
```

Listar só os jogos de PC que estão sendo jogados:

```bash
curl "http://localhost:3333/games?status=PLAYING&platform=PC"
```

Marcar um jogo como concluído:

```bash
curl -X PATCH http://localhost:3333/games/1/status \
  -H "Content-Type: application/json" \
  -d '{"status": "COMPLETED"}'
```

Erros sempre voltam no formato `{ "error": { "message": "...", "details": ["..."] } }`.
