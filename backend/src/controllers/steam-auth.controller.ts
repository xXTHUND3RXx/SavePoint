import { Request, Response } from 'express';
import { AppError } from '../errors/app-error';
import { SteamAuthService } from '../services/steam-auth.service';
import { SteamImportService } from '../services/steam-import.service';

interface Dependencies {
  appUrl: string;
  auth?: SteamAuthService;
  importer?: SteamImportService;
}

const UNAVAILABLE =
  'Login com a Steam indisponível: configure STEAM_API_KEY e as credenciais da IGDB no backend.';

/**
 * Login com a Steam. Como o navegador navega por estas rotas (não é fetch),
 * o resultado volta como redirecionamento para o frontend, com o resumo na URL.
 */
export class SteamAuthController {
  constructor(private readonly deps: Dependencies) {}

  login = (_req: Request, res: Response): void => {
    if (!this.deps.auth || !this.deps.importer) return this.back(res, { steam: 'error', message: UNAVAILABLE });
    res.redirect(this.deps.auth.buildLoginUrl());
  };

  callback = async (req: Request, res: Response): Promise<void> => {
    const { auth, importer } = this.deps;
    if (!auth || !importer) return this.back(res, { steam: 'error', message: UNAVAILABLE });

    try {
      const steamId = await auth.verify(req.query);
      const result = await importer.import({ kind: 'id', value: steamId });
      this.back(res, {
        steam: 'ok',
        imported: String(result.imported),
        updated: String(result.updated),
        unchanged: String(result.unchanged),
        skipped: String(result.skipped.length),
      });
    } catch (error) {
      // Erros esperados viram mensagem na tela; o resto segue para o errorHandler.
      if (!(error instanceof AppError)) throw error;
      this.back(res, { steam: 'error', message: error.message });
    }
  };

  private back(res: Response, params: Record<string, string>): void {
    res.redirect(`${this.deps.appUrl}/?${new URLSearchParams(params)}`);
  }
}
