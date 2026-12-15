import { SteamImportResult } from '../services/steam-import.service';

/** Formato da resposta de POST /games/import/steam. */
export const SteamImportView = {
  summary(result: SteamImportResult): { data: SteamImportResult } {
    return { data: result };
  },
};
