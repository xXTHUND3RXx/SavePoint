# SavePoint

> Quem tem muitos jogos em vários consoles e no computador acaba esquecendo quais já terminou, quais está jogando e quais ainda quer começar. O SavePoint junta tudo em uma lista só.

O **SavePoint** é uma biblioteca pessoal de jogos: você registra seus jogos (ou importa direto da Steam), marca em que ponto está em cada um e encontra rápido o que jogar a seguir.

## Funcionalidades

- **Biblioteca de jogos** com capa, gênero, plataforma, horas jogadas e a última vez que você jogou.
- **Acompanhamento de progresso** com quatro status: *ainda não começou*, *jogando*, *pausado* e *concluído*.
- **Filtros** por status e por plataforma, combináveis.
- **Importação da Steam** com um clique: o botão *Entrar com a Steam* faz o login oficial (OpenID) e traz a sua biblioteca, com horas e data da última partida. Jogos jogados recentemente entram como *jogando*, os antigos como *pausado* e os nunca abertos como *ainda não começou*. Reimportar atualiza as horas sem sobrescrever o status que você escolheu.
- **Capas automáticas** buscadas na [IGDB](https://www.igdb.com/), um grande catálogo público de jogos.
- **Integração com o Claude** por um servidor [MCP](mcp/savepoint-mcp-server/README.md): é possível perguntar "quais jogos de PC ainda não comecei?" ou pedir "marque Celeste como concluído".

## Tecnologias

| Camada | Tecnologias |
| --- | --- |
| Backend | Node.js (≥ 20.12), TypeScript, Express 5 |
| Frontend | React 19, Vite, TypeScript |
| Persistência | PostgreSQL (`pg`) em produção; arquivo JSON local em desenvolvimento |
| Integrações | IGDB (via autenticação Twitch), Steam Web API e Steam OpenID |
| Testes | Jest + Supertest (backend), Vitest + Testing Library (frontend), PGlite (Postgres em memória) |
| IA / agentes | Servidor MCP (`@modelcontextprotocol/sdk`) |
| Deploy | Vercel (frontend estático + função serverless) ou Railway (serviço único) |

## Arquitetura

O projeto é um monorepo com três pacotes independentes: `backend/`, `frontend/` e `mcp/savepoint-mcp-server/`.

```mermaid
flowchart LR
    Browser["Navegador<br/>(React)"] -->|/api| API
    Claude["Claude<br/>(MCP)"] -->|HTTP local| API
    subgraph API["Backend (Express)"]
        direction TB
        R[routes] --> C[controllers] --> V[validators] --> S[services] --> Repo[repositories]
        C --> Views[views]
    end
    S --> IGDB[(IGDB)]
    S --> Steam[(Steam)]
    Repo --> DB[(PostgreSQL<br/>ou JSON)]
```

### Backend: MVC em camadas

Uma requisição percorre `routes → controller → validator → service → repository`, e a resposta sai por uma *view*.

| Pasta | Responsabilidade |
| --- | --- |
| `models/` | O tipo `Game`, os status e seus rótulos em português. |
| `repositories/` | Persistência atrás de uma interface (`GameRepository`), com implementações em memória, em arquivo JSON e em PostgreSQL. |
| `views/` | Monta o JSON de resposta (`{ data }` / `{ data, total }`). |
| `controllers/` | Lê a requisição e delega; não contém regra de negócio. |
| `validators/` | Converte e valida entradas, devolvendo erros descritivos em português. |
| `services/` | Regras de negócio e integrações externas (IGDB, Steam). |
| `middlewares/`, `errors/` | Tratamento padronizado de erros e controle de acesso. |

### Decisões de projeto

- **Injeção de dependências por construtor.** `createApp()` recebe repositório, provedor de capas e serviços da Steam de fora. Em produção entram as implementações reais; nos testes, fakes. Nenhum teste chama a IGDB ou a Steam de verdade.
- **Armazenamento trocável.** Mudar de arquivo JSON para PostgreSQL foi só escrever outra implementação de `GameRepository` e escolher qual usar pela variável `DATABASE_URL`.
- **Integrações opcionais e tolerantes a falhas.** Sem as chaves da IGDB o app funciona normalmente, só sem capas. Se a IGDB estiver fora do ar, o jogo é cadastrado mesmo assim, com a capa vazia.
- **Login da Steam sem dependências de autenticação.** O login usa OpenID 2.0, e a resposta só é aceita depois que a própria Steam confirma a assinatura. O backend também confere se a resposta era mesmo destinada a ele.
- **Falha fechada.** Em produção o servidor se recusa a subir sem uma política de acesso explícita (veja [Controle de acesso](#controle-de-acesso)).

### Estrutura de pastas

```
SavePoint/
├── backend/                  API (Express + TypeScript)
│   ├── src/                  models, repositories, services, controllers, ...
│   └── tests/                unit/ e integration/
├── frontend/                 interface web (React + Vite)
├── mcp/savepoint-mcp-server/ servidor MCP para o Claude
├── api/                      função serverless da Vercel
├── vercel.json               configuração de deploy (Vercel)
└── railway.json              configuração de deploy (Railway)
```

## Como rodar localmente

Requisito: [Node.js](https://nodejs.org/) 20.12 ou mais recente.

```bash
# 1. Backend (http://localhost:3333)
cd backend
npm install
cp .env.example .env      # as chaves são opcionais, veja "Configuração"
npm run dev

# 2. Frontend, em outro terminal (http://localhost:5173)
cd frontend
npm install
npm run dev
```

Abra <http://localhost:5173>. Em desenvolvimento o servidor do Vite encaminha `/api` para o backend, então não há configuração de CORS.

Da raiz do projeto também funcionam `npm run dev` (backend) e `npm run dev:frontend`.

## Configuração

Todas as variáveis são definidas em `backend/.env` (modelo em `backend/.env.example`) e são opcionais em desenvolvimento.

| Variável | Para que serve |
| --- | --- |
| `IGDB_CLIENT_ID`, `IGDB_CLIENT_SECRET` | Capas, gêneros e identificação dos jogos. Crie um app em <https://dev.twitch.tv/console/apps> (exige autenticação em duas etapas na Twitch). |
| `STEAM_API_KEY` | Leitura da biblioteca Steam. Gere em <https://steamcommunity.com/dev/apikey>. A importação exige também as chaves da IGDB. |
| `DATABASE_URL` | Conexão PostgreSQL. Vazia, os jogos ficam em `backend/data/games.json`. |
| `ACCESS_PASSWORD` | Senha única de acesso ao app. |
| `OPEN_ACCESS` | `true` mantém o app aberto, sem senha, mesmo em produção. |
| `APP_URL` | Endereço público do frontend (para onde o login da Steam volta). Padrão: `http://localhost:5173`. |
| `PORT`, `DATA_FILE` | Porta (padrão 3333) e caminho do arquivo JSON. |

Para importar a biblioteca da Steam, os **detalhes dos jogos** do perfil precisam estar públicos.

## API

As rotas respondem na raiz (`/games`) e também sob `/api` (`/api/games`), que é o caminho usado pelo frontend.

| Método | Rota | Função |
| --- | --- | --- |
| `POST` | `/games` | Cadastrar um jogo |
| `GET` | `/games?status=&platform=` | Listar jogos (filtros opcionais, combináveis) |
| `PATCH` | `/games/:id/status` | Atualizar o status |
| `GET` | `/auth/steam` | Iniciar o login com a Steam e importar a biblioteca |
| `POST` | `/games/import/steam` | Importar a biblioteca a partir de um SteamID (`{ "steamId": "..." }`) |
| `GET` | `/health` | Verificação de saúde |

**Status:** `BACKLOG` (ainda não começou), `PLAYING` (jogando), `PAUSED` (já jogou, mas parou) e `COMPLETED` (concluído).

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

Os erros seguem sempre o formato `{ "error": { "message": "...", "details": ["..."] } }`.

## Testes

```bash
npm test                       # na raiz: backend + frontend
```

Dentro de `backend/` também há `npm run test:unit`, `npm run test:integration`, `npm run test:coverage` e `npm run typecheck`.

- **Unitários:** validadores, serviços, repositórios (o de PostgreSQL roda contra um Postgres real em memória, com PGlite) e as integrações com IGDB e Steam, sempre com `fetch` falso.
- **Integração:** as rotas HTTP completas, com Supertest, usando repositório em memória e fakes das integrações.
- **Frontend:** componentes e fluxos da tela com uma API falsa.

## Servidor MCP

O pacote [`mcp/savepoint-mcp-server`](mcp/savepoint-mcp-server/README.md) expõe a biblioteca ao Claude por duas ferramentas, `listar_jogos` e `atualizar_status_jogo`. Ele não acessa os dados diretamente: conversa com a API do backend, que precisa estar rodando. O passo a passo de instalação está no README do próprio pacote.

## Deploy

O repositório traz configuração pronta para duas hospedagens:

- **Vercel:** o frontend é servido como site estático e a API roda como função serverless (`api/index.ts`), no mesmo domínio. Como a Vercel não guarda arquivos entre requisições, é obrigatório um banco PostgreSQL (por exemplo, o Neon pelo Marketplace da Vercel), informado em `DATABASE_URL`.
- **Railway:** um serviço único, em que o backend serve também o frontend compilado (`railway.json`). Os jogos podem ficar em um volume persistente (`DATA_FILE=/data/games.json`) ou em PostgreSQL.

Nas duas, defina as variáveis da seção [Configuração](#configuração) no painel da hospedagem e configure `APP_URL` se usar domínio próprio.

### Controle de acesso

O SavePoint não tem contas de usuário: existe uma única biblioteca compartilhada. Por isso, em produção o servidor exige uma política explícita e **não sobe sem ela**:

- `ACCESS_PASSWORD`: protege o app com uma senha (o navegador pede ao abrir; o nome de usuário é ignorado).
- `OPEN_ACCESS=true`: deixa o app aberto de propósito, útil em demonstrações. Qualquer pessoa com o link pode ver e alterar a biblioteca, e cada login com a Steam importa os jogos daquela conta para a mesma lista.

## Limitações e próximos passos

- Biblioteca única, sem contas de usuário nem bibliotecas separadas por pessoa.
- A importação da Steam cobre apenas jogos de PC (Steam) e depende de o perfil estar público.
- A importação de bibliotecas muito grandes pode levar dezenas de segundos.
- Ideias futuras: contas de usuário, recomendações de "o que jogar agora" com IA e histórico de horas ao longo do tempo.
