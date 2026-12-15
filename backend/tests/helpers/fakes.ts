import { Game, GameStatus } from '../../src/models/game';
import { CoverProvider } from '../../src/services/cover-provider';
import { CatalogEntry, GameCatalog } from '../../src/services/game-catalog';
import { Logger } from '../../src/services/game.service';
import { SteamLibraryProvider, SteamOwnedGame } from '../../src/services/steam-library-provider';

/** IGDB falsa: devolve capas a partir de um mapa externalId → url. */
export class FakeCoverProvider implements CoverProvider {
  calls: number[] = [];
  error?: Error;

  constructor(private readonly covers: Record<number, string> = {}) {}

  async findCoverUrl(externalId: number): Promise<string | null> {
    this.calls.push(externalId);
    if (this.error) throw this.error;
    return this.covers[externalId] ?? null;
  }
}

export const silentLogger: Logger = { warn: () => undefined };

export function makeGame(overrides: Partial<Game> = {}): Game {
  return {
    id: 1,
    externalId: 1942,
    title: 'The Witcher 3: Wild Hunt',
    genre: 'RPG',
    platform: 'PC',
    status: GameStatus.BACKLOG,
    hoursPlayed: 0,
    lastPlayedAt: null,
    coverUrl: '',
    ...overrides,
  };
}

/** Corpo válido para POST /games. */
export function makeGamePayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    externalId: 1942,
    title: 'The Witcher 3: Wild Hunt',
    genre: 'RPG',
    platform: 'PC',
    ...overrides,
  };
}

/** Steam falsa: biblioteca por SteamID e nomes personalizados por vanity. */
export class FakeSteamLibraryProvider implements SteamLibraryProvider {
  constructor(
    private readonly libraries: Record<string, SteamOwnedGame[]> = {},
    private readonly vanities: Record<string, string> = {},
  ) {}

  async resolveVanityUrl(vanityName: string): Promise<string | null> {
    return this.vanities[vanityName] ?? null;
  }

  async getOwnedGames(steamId: string): Promise<SteamOwnedGame[]> {
    return this.libraries[steamId] ?? [];
  }
}

/** Catálogo falso: mapa appid da Steam → entrada da IGDB. */
export class FakeGameCatalog implements GameCatalog {
  constructor(private readonly entries: Record<number, CatalogEntry> = {}) {}

  async findBySteamAppIds(appIds: number[]): Promise<Map<number, CatalogEntry>> {
    const found = new Map<number, CatalogEntry>();
    for (const id of appIds) if (this.entries[id]) found.set(id, this.entries[id]);
    return found;
  }
}

export const STEAM_ID = '76561198000000000';
