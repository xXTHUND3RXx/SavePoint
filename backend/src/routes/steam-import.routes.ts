import { Router } from 'express';
import { AppError } from '../errors/app-error';
import { SteamImportController } from '../controllers/steam-import.controller';

/** Sem `controller` (Steam ou IGDB não configuradas), a rota responde 503. */
export function createSteamImportRoutes(controller?: SteamImportController): Router {
  const router = Router();

  router.post('/steam', (req, res, next) => {
    if (!controller) {
      throw new AppError(
        503,
        'Importação da Steam indisponível: configure STEAM_API_KEY e as credenciais da IGDB no backend.',
      );
    }
    return controller.import(req, res).catch(next);
  });

  return router;
}
