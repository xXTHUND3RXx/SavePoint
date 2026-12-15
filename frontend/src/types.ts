/** Espelha o contrato da API em backend/src/models/game.ts. */
export type GameStatus = 'BACKLOG' | 'PLAYING' | 'PAUSED' | 'COMPLETED';

export const GAME_STATUSES: readonly GameStatus[] = ['BACKLOG', 'PLAYING', 'PAUSED', 'COMPLETED'];

export const STATUS_LABELS: Record<GameStatus, string> = {
  BACKLOG: 'Ainda não começou',
  PLAYING: 'Jogando',
  PAUSED: 'Pausado',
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
  /** Última vez que jogou (ISO 8601) ou null. */
  lastPlayedAt: string | null;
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
  lastPlayedAt?: string | null;
  coverUrl?: string;
}

export interface GameFilters {
  status?: GameStatus;
  platform?: string;
}
