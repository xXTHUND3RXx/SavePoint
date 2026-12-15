import { Request, Response } from 'express';
import { SteamImportService } from '../services/steam-import.service';
import { parseSteamImportInput } from '../validators/steam-import.validator';
import { SteamImportView } from '../views/steam-import.view';

export class SteamImportController {
  constructor(private readonly service: SteamImportService) {}

  import = async (req: Request, res: Response): Promise<void> => {
    const profile = parseSteamImportInput(req.body);
    const result = await this.service.import(profile);
    res.json(SteamImportView.summary(result));
  };
}
