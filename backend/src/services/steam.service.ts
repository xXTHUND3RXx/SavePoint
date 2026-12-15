import { AppError } from '../errors/app-error';
import { SteamLibraryProvider, SteamOwnedGame } from './steam-library-provider';

export const STEAM_API_URL = 'https://api.steampowered.com';

export class SteamError extends AppError {
  constructor(message: string) {
    super(502, message);
  }
}

interface OwnedGamesResponse {
  response?: { games?: { appid: number; name?: string; playtime_forever?: number; rtime_last_played?: number }[] };
}

interface VanityResponse {
  response?: { success?: number; steamid?: string };
}

/** Cliente da Steam Web API (https://steamcommunity.com/dev). */
export class SteamService implements SteamLibraryProvider {
  constructor(
    private readonly apiKey: string,
    private readonly fetchFn: typeof fetch = (input, init) => fetch(input, init),
  ) {}

  async resolveVanityUrl(vanityName: string): Promise<string | null> {
    const data = await this.get<VanityResponse>('ISteamUser/ResolveVanityURL/v1/', { vanityurl: vanityName });
    return data.response?.success === 1 && data.response.steamid ? data.response.steamid : null;
  }

  async getOwnedGames(steamId: string): Promise<SteamOwnedGame[]> {
    const data = await this.get<OwnedGamesResponse>('IPlayerService/GetOwnedGames/v1/', {
      steamid: steamId,
      include_appinfo: 'true',
    });

    // Perfil privado: a Steam responde 200 com `response` vazio.
    return (data.response?.games ?? []).map((game) => ({
      appId: game.appid,
      name: game.name ?? `App ${game.appid}`,
      playtimeMinutes: game.playtime_forever ?? 0,
      // Segundos Unix; 0 quando nunca jogou.
      lastPlayedAt: game.rtime_last_played ? new Date(game.rtime_last_played * 1000) : null,
    }));
  }

  private async get<T>(path: string, params: Record<string, string>): Promise<T> {
    const query = new URLSearchParams({ key: this.apiKey, format: 'json', ...params });
    let response: Response;
    try {
      response = await this.fetchFn(`${STEAM_API_URL}/${path}?${query}`);
    } catch {
      // A mensagem original pode conter a URL (e a chave), então não é repassada.
      throw new SteamError('Não foi possível conectar à Steam.');
    }
    if (!response.ok) throw new SteamError(`A Steam respondeu com status ${response.status}.`);
    return (await response.json()) as T;
  }
}
