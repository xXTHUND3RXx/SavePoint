import { existsSync } from 'node:fs';
import { Pool } from 'pg';
import { Express } from 'express';
import { createApp } from './app';
import { AppConfig } from './config/env';
import { GameRepository } from './repositories/game.repository';
import { JsonFileGameRepository } from './repositories/json-file-game.repository';
import { PostgresGameRepository } from './repositories/postgres-game.repository';
import { CoverProvider, NoCoverProvider } from './services/cover-provider';
import { IgdbService } from './services/igdb.service';
import { SteamAuthService } from './services/steam-auth.service';
import { SteamImportService } from './services/steam-import.service';
import { SteamService } from './services/steam.service';

function createRepository(config: AppConfig): GameRepository {
  if (config.databaseUrl) {
    // Poucas conexões: em serverless cada instância abre as suas.
    return new PostgresGameRepository(new Pool({ connectionString: config.databaseUrl, max: 3 }));
  }
  return new JsonFileGameRepository(config.dataFile);
}

/**
 * Liga as implementações reais (banco, IGDB, Steam) ao app. Usado pelo
 * servidor tradicional (`server.ts`) e pela função da Vercel (`api/index.ts`).
 */
export function createDefaultApp(config: AppConfig): Express {
  const igdb = config.igdb ? new IgdbService(config.igdb) : null;
  let coverProvider: CoverProvider = new NoCoverProvider();
  if (igdb) coverProvider = igdb;
  else console.warn('IGDB não configurada (IGDB_CLIENT_ID/IGDB_CLIENT_SECRET): capas não serão buscadas.');

  const gameRepository = createRepository(config);

  let steamImportService: SteamImportService | undefined;
  let steamAuthService: SteamAuthService | undefined;
  if (config.steamApiKey && igdb) {
    steamImportService = new SteamImportService(new SteamService(config.steamApiKey), igdb, gameRepository);
    // O retorno da Steam passa por /api, o mesmo caminho que o navegador usa.
    steamAuthService = new SteamAuthService(`${config.appUrl}/api/auth/steam/callback`, config.appUrl);
  } else {
    console.warn('Importação da Steam desativada: exige STEAM_API_KEY e as credenciais da IGDB.');
  }

  return createApp({
    gameRepository,
    coverProvider,
    steamImportService,
    steamAuthService,
    appUrl: config.appUrl,
    accessPassword: config.accessPassword ?? undefined,
    staticDir: existsSync(config.staticDir) ? config.staticDir : undefined,
  });
}
