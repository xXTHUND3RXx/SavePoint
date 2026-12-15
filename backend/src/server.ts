import { createApp } from './app';
import { loadConfig, loadEnvFile } from './config/env';
import { JsonFileGameRepository } from './repositories/json-file-game.repository';
import { CoverProvider, NoCoverProvider } from './services/cover-provider';
import { IgdbService } from './services/igdb.service';
import { SteamAuthService } from './services/steam-auth.service';
import { SteamImportService } from './services/steam-import.service';
import { SteamService } from './services/steam.service';

loadEnvFile();
const config = loadConfig();

let coverProvider: CoverProvider;
let igdb: IgdbService | null = null;
if (config.igdb) {
  igdb = new IgdbService(config.igdb);
  coverProvider = igdb;
} else {
  console.warn('IGDB não configurada (IGDB_CLIENT_ID/IGDB_CLIENT_SECRET): capas não serão buscadas.');
  coverProvider = new NoCoverProvider();
}

const gameRepository = new JsonFileGameRepository(config.dataFile);

let steamImportService: SteamImportService | undefined;
let steamAuthService: SteamAuthService | undefined;
if (config.steamApiKey && igdb) {
  steamImportService = new SteamImportService(new SteamService(config.steamApiKey), igdb, gameRepository);
  // O retorno da Steam passa pelo proxy do frontend (/api), o mesmo caminho que o navegador usa.
  steamAuthService = new SteamAuthService(`${config.appUrl}/api/auth/steam/callback`, config.appUrl);
} else {
  console.warn('Importação da Steam desativada: exige STEAM_API_KEY e as credenciais da IGDB.');
}

const app = createApp({
  gameRepository,
  coverProvider,
  steamImportService,
  steamAuthService,
  appUrl: config.appUrl,
});

app.listen(config.port, () => {
  console.log(`SavePoint API rodando em http://localhost:${config.port}`);
  console.log(`Jogos salvos em ${config.dataFile}`);
});
