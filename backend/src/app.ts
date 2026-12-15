import express, { Express, Router } from 'express';
import { GameController } from './controllers/game.controller';
import { SteamAuthController } from './controllers/steam-auth.controller';
import { SteamImportController } from './controllers/steam-import.controller';
import { requireAccessPassword } from './middlewares/access-password';
import { errorHandler, notFoundHandler } from './middlewares/error-handler';
import { GameRepository } from './repositories/game.repository';
import { createGameRoutes } from './routes/game.routes';
import { createSteamAuthRoutes } from './routes/steam-auth.routes';
import { createSteamImportRoutes } from './routes/steam-import.routes';
import { CoverProvider } from './services/cover-provider';
import { GameService, Logger } from './services/game.service';
import { SteamAuthService } from './services/steam-auth.service';
import { SteamImportService } from './services/steam-import.service';

export interface AppDependencies {
  gameRepository: GameRepository;
  coverProvider: CoverProvider;
  logger?: Logger;
  /** Opcional: sem ele, POST /games/import/steam responde 503. */
  steamImportService?: SteamImportService;
  /** Opcional: habilita o login com a Steam (GET /auth/steam). */
  steamAuthService?: SteamAuthService;
  /** Endereço do frontend, para onde o login redireciona. */
  appUrl?: string;
  /** Opcional: exige esta senha (HTTP Basic) em todas as rotas, menos /health. */
  accessPassword?: string;
  /** Opcional: pasta do frontend compilado, servida na raiz. */
  staticDir?: string;
}

/**
 * Monta a aplicação Express. As dependências chegam de fora para que os
 * testes possam usar armazenamento em memória e uma IGDB falsa.
 */
export function createApp({
  gameRepository,
  coverProvider,
  logger,
  steamImportService,
  steamAuthService,
  appUrl = 'http://localhost:5173',
  accessPassword,
  staticDir,
}: AppDependencies): Express {
  const app = express();
  if (accessPassword) app.use(requireAccessPassword(accessPassword));
  app.use(express.json());

  const gameService = new GameService(gameRepository, coverProvider, logger);
  const gameController = new GameController(gameService);

  const api = Router();
  api.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  api.use(
    '/auth',
    createSteamAuthRoutes(
      new SteamAuthController({ appUrl, auth: steamAuthService, importer: steamImportService }),
    ),
  );
  api.use(
    '/games/import',
    createSteamImportRoutes(steamImportService && new SteamImportController(steamImportService)),
  );
  api.use('/games', createGameRoutes(gameController));

  // Mesmas rotas na raiz (MCP, curl) e sob /api (frontend: em dev o proxy do Vite tira o prefixo;
  // em produção o navegador chama /api direto).
  app.use(api);
  app.use('/api', api);

  if (staticDir) app.use(express.static(staticDir));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
