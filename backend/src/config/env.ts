import { resolve } from 'node:path';
import { IgdbCredentials } from '../services/igdb.service';

/** Pasta raiz do backend (funciona tanto em src/ quanto em dist/). */
const BACKEND_ROOT = resolve(__dirname, '..', '..');

export interface AppConfig {
  port: number;
  dataFile: string;
  igdb: IgdbCredentials | null;
  steamApiKey: string | null;
  /** Endereço do frontend (login com a Steam volta para ele). */
  appUrl: string;
  /** Senha única de acesso ao app; `null` = sem senha. */
  accessPassword: string | null;
  /** `OPEN_ACCESS=true`: em produção, permite rodar sem senha de propósito (ex.: demonstração). */
  openAccess: boolean;
  /** Conexão PostgreSQL (Neon/Vercel). Sem ela, os jogos ficam no arquivo JSON. */
  databaseUrl: string | null;
  /** Em produção a senha é obrigatória. */
  isProduction: boolean;
  /** Pasta do frontend compilado (existe depois de `npm run build`). */
  staticDir: string;
}

/** Carrega o arquivo .env, se existir. */
export function loadEnvFile(path = resolve(BACKEND_ROOT, '.env')): void {
  try {
    process.loadEnvFile(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
}

/** APP_URL explícita, ou o domínio de produção que a Vercel informa, ou o servidor do Vite. */
function resolveAppUrl(env: NodeJS.ProcessEnv): string {
  const vercelHost = env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  const url = env.APP_URL?.trim() || (vercelHost ? `https://${vercelHost}` : 'http://localhost:5173');
  return url.replace(/\/+$/, '');
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const port = Number(env.PORT ?? 3333);
  if (!Number.isInteger(port) || port <= 0) {
    throw new Error(`PORT inválida: "${env.PORT}".`);
  }

  const clientId = env.IGDB_CLIENT_ID?.trim();
  const clientSecret = env.IGDB_CLIENT_SECRET?.trim();

  return {
    port,
    dataFile: resolve(BACKEND_ROOT, env.DATA_FILE ?? 'data/games.json'),
    igdb: clientId && clientSecret ? { clientId, clientSecret } : null,
    steamApiKey: env.STEAM_API_KEY?.trim() || null,
    accessPassword: env.ACCESS_PASSWORD || null,
    openAccess: env.OPEN_ACCESS === 'true',
    databaseUrl: env.DATABASE_URL?.trim() || env.POSTGRES_URL?.trim() || null,
    isProduction: env.NODE_ENV === 'production' || Boolean(env.RAILWAY_ENVIRONMENT) || Boolean(env.VERCEL),
    staticDir: resolve(BACKEND_ROOT, '..', 'frontend', 'dist'),
    appUrl: resolveAppUrl(env),
  };
}
