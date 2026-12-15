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

// Falha fechada: sem senha (e sem OPEN_ACCESS=true) o app ficaria aberto por engano; sem banco os jogos se perderiam
// (a Vercel não tem disco persistente).
if (!config.accessPassword && config.openAccess) {
  console.warn('ATENÇÃO: app aberto, sem senha (OPEN_ACCESS=true).');
}

export default !config.accessPassword && !config.openAccess
  ? misconfigured('Defina ACCESS_PASSWORD no projeto da Vercel (ou OPEN_ACCESS=true para deixar o app aberto de propósito).')
  : !config.databaseUrl
    ? misconfigured('DATABASE_URL é obrigatória na Vercel (não há disco persistente). Conecte um banco Postgres ao projeto.')
    : createDefaultApp(config);
