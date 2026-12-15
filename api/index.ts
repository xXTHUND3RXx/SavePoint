import type { IncomingMessage, ServerResponse } from 'node:http';
import { loadConfig, loadEnvFile } from '../backend/src/config/env';
import { createDefaultApp } from '../backend/src/create-default-app';

/**
 * Função da Vercel: reaproveita o mesmo app Express do servidor tradicional.
 * O frontend é servido pela própria Vercel (frontend/dist); esta função atende /api/*.
 */
loadEnvFile();
const config = loadConfig();

function misconfigured(message: string) {
  console.error(message);
  return (_req: IncomingMessage, res: ServerResponse): void => {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: { message } }));
  };
}

// Falha fechada: sem senha o app ficaria aberto; sem banco os jogos se perderiam (a Vercel não tem disco persistente).
export default !config.accessPassword
  ? misconfigured('ACCESS_PASSWORD é obrigatória. Defina a variável de ambiente no projeto da Vercel.')
  : !config.databaseUrl
    ? misconfigured('DATABASE_URL é obrigatória na Vercel (não há disco persistente). Conecte um banco Postgres ao projeto.')
    : createDefaultApp(config);
