import { Router } from 'express';
import { SteamAuthController } from '../controllers/steam-auth.controller';

export function createSteamAuthRoutes(controller: SteamAuthController): Router {
  const router = Router();

  router.get('/steam', controller.login);
  router.get('/steam/callback', controller.callback);

  return router;
}
