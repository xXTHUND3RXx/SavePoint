import { CoverProvider } from './cover-provider';
import { CatalogEntry, GameCatalog } from './game-catalog';

export interface IgdbCredentials {
  clientId: string;
  clientSecret: string;
}

export const TWITCH_TOKEN_URL = 'https://id.twitch.tv/oauth2/token';
export const IGDB_GAMES_URL = 'https://api.igdb.com/v4/games';
export const IGDB_EXTERNAL_GAMES_URL = 'https://api.igdb.com/v4/external_games';

/** Máximo de registros por consulta da IGDB. */
const IGDB_PAGE_SIZE = 500;
/** Origem "Steam" em external_game_source. */
const STEAM_SOURCE_ID = 1;
export const IGDB_IMAGE_BASE_URL = 'https://images.igdb.com/igdb/image/upload/t_cover_big';

/** Margem para renovar o token antes de ele expirar de fato. */
const TOKEN_EXPIRY_MARGIN_MS = 60_000;

interface TwitchTokenResponse {
  access_token: string;
  expires_in: number;
}

interface IgdbGame {
  id: number;
  cover?: { image_id?: string };
}

interface IgdbExternalGame {
  uid: string;
  game?: { id: number; genres?: { name: string }[]; cover?: { image_id?: string } };
}

function coverUrlFrom(imageId?: string): string | null {
  return imageId ? `${IGDB_IMAGE_BASE_URL}/${imageId}.jpg` : null;
}

export class IgdbError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'IgdbError';
  }
}

/**
 * Busca capas de jogos na IGDB (https://api-docs.igdb.com).
 * A autenticação é feita pela Twitch (client credentials) e o token
 * fica guardado até perto de expirar.
 */
export class IgdbService implements CoverProvider, GameCatalog {
  private token?: { value: string; expiresAt: number };

  constructor(
    private readonly credentials: IgdbCredentials,
    private readonly fetchFn: typeof fetch = (input, init) => fetch(input, init),
    private readonly now: () => number = Date.now,
  ) {}

  async findCoverUrl(externalId: number): Promise<string | null> {
    const games = await this.query<IgdbGame>(IGDB_GAMES_URL, `fields cover.image_id; where id = ${externalId};`);
    return coverUrlFrom(games[0]?.cover?.image_id);
  }

  async findBySteamAppIds(appIds: number[]): Promise<Map<number, CatalogEntry>> {
    const found = new Map<number, CatalogEntry>();

    for (let start = 0; start < appIds.length; start += IGDB_PAGE_SIZE) {
      const uids = appIds
        .slice(start, start + IGDB_PAGE_SIZE)
        .map((id) => `"${id}"`)
        .join(',');
      const rows = await this.query<IgdbExternalGame>(
        IGDB_EXTERNAL_GAMES_URL,
        `fields uid, game.id, game.genres.name, game.cover.image_id; ` +
          `where external_game_source = ${STEAM_SOURCE_ID} & uid = (${uids}); limit ${IGDB_PAGE_SIZE};`,
      );

      for (const row of rows) {
        if (!row.game) continue;
        found.set(Number(row.uid), {
          externalId: row.game.id,
          genre: row.game.genres?.[0]?.name ?? '',
          coverUrl: coverUrlFrom(row.game.cover?.image_id),
        });
      }
    }
    return found;
  }

  private async query<T>(url: string, body: string): Promise<T[]> {
    const token = await this.getAccessToken();

    const response = await this.fetchFn(url, {
      method: 'POST',
      headers: {
        'Client-ID': this.credentials.clientId,
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
        'Content-Type': 'text/plain',
      },
      body,
    });

    if (response.status === 401) this.token = undefined;
    if (!response.ok) {
      throw new IgdbError(`IGDB respondeu com status ${response.status}.`);
    }

    return (await response.json()) as T[];
  }

  private async getAccessToken(): Promise<string> {
    if (this.token && this.token.expiresAt > this.now()) return this.token.value;

    const params = new URLSearchParams({
      client_id: this.credentials.clientId,
      client_secret: this.credentials.clientSecret,
      grant_type: 'client_credentials',
    });

    const response = await this.fetchFn(`${TWITCH_TOKEN_URL}?${params}`, { method: 'POST' });
    if (!response.ok) {
      throw new IgdbError(`Falha ao autenticar na Twitch/IGDB (status ${response.status}).`);
    }

    const data = (await response.json()) as TwitchTokenResponse;
    this.token = {
      value: data.access_token,
      expiresAt: this.now() + data.expires_in * 1000 - TOKEN_EXPIRY_MARGIN_MS,
    };
    return this.token.value;
  }
}
