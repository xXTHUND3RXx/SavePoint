/** Espelha o contrato da API em backend/src/models/game.ts. */
export type GameStatus = 'BACKLOG' | 'PLAYING' | 'COMPLETED';

export const GAME_STATUSES: readonly GameStatus[] = ['BACKLOG', 'PLAYING', 'COMPLETED'];

export const STATUS_LABELS: Record<GameStatus, string> = {
  BACKLOG: 'Ainda não começou',
  PLAYING: 'Jogando',
  COMPLETED: 'Concluído',
};

export interface Game {
  id: number;
  externalId: number;
  title: string;
  genre: string;
  platform: string;
  status: GameStatus;
  hoursPlayed: number;
  coverUrl: string;
  statusLabel?: string;
}

export interface NewGameInput {
  externalId: number;
  title: string;
  genre: string;
  platform: string;
  status?: GameStatus;
  hoursPlayed?: number;
  coverUrl?: string;
}

export interface GameFilters {
  status?: GameStatus;
  platform?: string;
}

export interface SteamImportResult {
  imported: number;
  updated: number;
  unchanged: number;
  /** Jogos que a IGDB não reconheceu e não foram importados. */
  skipped: string[];
}
