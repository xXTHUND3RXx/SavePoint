import { AppError, NotFoundError } from '../errors/app-error';
import { GameStatus } from '../models/game';
import { GameRepository } from '../repositories/game.repository';
import { SteamProfileRef } from '../validators/steam-import.validator';
import { GameCatalog } from './game-catalog';
import { SteamLibraryProvider } from './steam-library-provider';

export const STEAM_PLATFORM = 'PC (Steam)';
const UNKNOWN_GENRE = 'Não informado';

export interface SteamImportResult {
  /** Jogos novos na biblioteca. */
  imported: number;
  /** Jogos que já existiam e tiveram as horas atualizadas. */
  updated: number;
  /** Jogos que já existiam e continuam iguais. */
  unchanged: number;
  /** Nomes dos jogos que a IGDB não reconheceu (não foram importados). */
  skipped: string[];
}

/** Conta sem jogos visíveis: perfil privado ou biblioteca vazia. */
export class SteamLibraryUnavailableError extends AppError {
  constructor() {
    super(
      422,
      'Nenhum jogo encontrado. Se a conta tem jogos, deixe os "Detalhes dos jogos" do perfil Steam como públicos e tente de novo.',
    );
  }
}

function coverFromSteam(appId: number): string {
  return `https://cdn.cloudflare.steamstatic.com/steam/apps/${appId}/library_600x900.jpg`;
}

/** Importa a biblioteca de uma conta Steam para a biblioteca do SavePoint. */
export class SteamImportService {
  constructor(
    private readonly steam: SteamLibraryProvider,
    private readonly catalog: GameCatalog,
    private readonly repository: GameRepository,
  ) {}

  async import(profile: SteamProfileRef): Promise<SteamImportResult> {
    const steamId = await this.resolveSteamId(profile);
    const owned = await this.steam.getOwnedGames(steamId);
    if (owned.length === 0) throw new SteamLibraryUnavailableError();

    const catalog = await this.catalog.findBySteamAppIds(owned.map((game) => game.appId));
    const result: SteamImportResult = { imported: 0, updated: 0, unchanged: 0, skipped: [] };

    // Em sequência: se dois appids apontam para o mesmo jogo da IGDB, o segundo vira "já existe".
    for (const game of owned) {
      const entry = catalog.get(game.appId);
      if (!entry) {
        result.skipped.push(game.name);
        continue;
      }

      const hoursPlayed = Math.round((game.playtimeMinutes / 60) * 10) / 10;
      const existing = await this.repository.findByExternalId(entry.externalId);

      if (existing) {
        // O status escolhido pelo jogador nunca é sobrescrito.
        if (existing.hoursPlayed === hoursPlayed) {
          result.unchanged++;
        } else {
          await this.repository.updateHoursPlayed(existing.id, hoursPlayed);
          result.updated++;
        }
        continue;
      }

      await this.repository.create({
        externalId: entry.externalId,
        title: game.name,
        genre: entry.genre || UNKNOWN_GENRE,
        platform: STEAM_PLATFORM,
        status: hoursPlayed > 0 ? GameStatus.PLAYING : GameStatus.BACKLOG,
        hoursPlayed,
        coverUrl: entry.coverUrl ?? coverFromSteam(game.appId),
      });
      result.imported++;
    }

    return result;
  }

  private async resolveSteamId(profile: SteamProfileRef): Promise<string> {
    if (profile.kind === 'id') return profile.value;

    const steamId = await this.steam.resolveVanityUrl(profile.value);
    if (!steamId) throw new NotFoundError(`Perfil Steam "${profile.value}" não encontrado.`);
    return steamId;
  }
}
