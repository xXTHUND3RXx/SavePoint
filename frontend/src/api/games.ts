import type { Game, GameFilters, GameStatus, NewGameInput, SteamImportResult } from '../types';

/** Erro devolvido pela API no formato { error: { message, details? } }. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly details: string[] = [],
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface GamesApi {
  list(filters?: GameFilters): Promise<{ data: Game[]; total: number }>;
  create(input: NewGameInput): Promise<Game>;
  updateStatus(id: number, status: GameStatus): Promise<Game>;
  importSteam(steamId: string): Promise<SteamImportResult>;
}

export function createGamesApi(baseUrl = '/api', fetchFn: typeof fetch = (...a) => fetch(...a)): GamesApi {
  async function request<T>(path: string, init?: RequestInit): Promise<T> {
    let response: Response;
    try {
      response = await fetchFn(`${baseUrl}${path}`, {
        ...init,
        headers: { 'Content-Type': 'application/json', ...init?.headers },
      });
    } catch {
      throw new ApiError('Não foi possível conectar à API. O backend está rodando?', 0);
    }

    const body = await response.json().catch(() => null);
    if (!response.ok) {
      const error = body?.error;
      throw new ApiError(error?.message ?? `Erro ${response.status}`, response.status, error?.details ?? []);
    }
    return body as T;
  }

  return {
    list(filters = {}) {
      const params = new URLSearchParams();
      if (filters.status) params.set('status', filters.status);
      if (filters.platform?.trim()) params.set('platform', filters.platform.trim());
      const query = params.toString();
      return request(`/games${query ? `?${query}` : ''}`);
    },
    async create(input) {
      const { data } = await request<{ data: Game }>('/games', { method: 'POST', body: JSON.stringify(input) });
      return data;
    },
    async updateStatus(id, status) {
      const { data } = await request<{ data: Game }>(`/games/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      return data;
    },
    async importSteam(steamId) {
      const { data } = await request<{ data: SteamImportResult }>('/games/import/steam', {
        method: 'POST',
        body: JSON.stringify({ steamId }),
      });
      return data;
    },
  };
}
