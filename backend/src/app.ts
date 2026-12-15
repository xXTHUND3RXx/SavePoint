import express, { Express } from 'express';
import { GameController } from './controllers/game.controller';
import { SteamAuthController } from './controllers/steam-auth.controller';
import { SteamImportController } from './controllers/steam-import.controller';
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
}: AppDependencies): Express {
  const app = express();
  app.use(express.json());

  const gameService = new GameService(gameRepository, coverProvider, logger);
  const gameController = new GameController(gameService);

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  app.use(
    '/auth',
    createSteamAuthRoutes(
      new SteamAuthController({ appUrl, auth: steamAuthService, importer: steamImportService }),
    ),
  );
  app.use(
    '/games/import',
    createSteamImportRoutes(steamImportService && new SteamImportController(steamImportService)),
  );
  app.use('/games', createGameRoutes(gameController));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
