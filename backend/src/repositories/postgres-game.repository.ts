import { Game, GameFilters, GameStatus, NewGame } from '../models/game';
import { GameRepository, Playtime } from './game.repository';

/** O mínimo que o repositório precisa de um cliente SQL (satisfeito por `pg.Pool` e pelo PGlite). */
export interface SqlClient {
  query(text: string, params?: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
}

const CREATE_TABLE = `
  CREATE TABLE IF NOT EXISTS games (
    id             SERIAL PRIMARY KEY,
    external_id    INTEGER NOT NULL,
    title          TEXT NOT NULL,
    genre          TEXT NOT NULL,
    platform       TEXT NOT NULL,
    status         TEXT NOT NULL,
    hours_played   DOUBLE PRECISION NOT NULL DEFAULT 0,
    last_played_at TIMESTAMPTZ,
    cover_url      TEXT NOT NULL DEFAULT ''
  )`;

function toGame(row: Record<string, unknown>): Game {
  const lastPlayedAt = row.last_played_at as Date | null;
  return {
    id: Number(row.id),
    externalId: Number(row.external_id),
    title: row.title as string,
    genre: row.genre as string,
    platform: row.platform as string,
    status: row.status as GameStatus,
    hoursPlayed: Number(row.hours_played),
    lastPlayedAt: lastPlayedAt ? new Date(lastPlayedAt).toISOString() : null,
    coverUrl: row.cover_url as string,
  };
}

/**
 * Armazenamento em PostgreSQL (ex.: Neon na Vercel). A tabela é criada na
 * primeira utilização, então não há passo de migração separado.
 */
export class PostgresGameRepository implements GameRepository {
  private schema?: Promise<void>;

  constructor(private readonly db: SqlClient) {}

  async findAll(filters: GameFilters = {}): Promise<Game[]> {
    const rows = await this.query(
      `SELECT * FROM games
        WHERE ($1::text IS NULL OR status = $1)
          AND ($2::text IS NULL OR lower(platform) = lower($2))
        ORDER BY id`,
      [filters.status ?? null, filters.platform?.trim() || null],
    );
    return rows.map(toGame);
  }

  async findById(id: number): Promise<Game | undefined> {
    return this.one('SELECT * FROM games WHERE id = $1', [id]);
  }

  async findByExternalId(externalId: number): Promise<Game | undefined> {
    return this.one('SELECT * FROM games WHERE external_id = $1 ORDER BY id LIMIT 1', [externalId]);
  }

  async create(data: NewGame): Promise<Game> {
    const game = await this.one(
      `INSERT INTO games (external_id, title, genre, platform, status, hours_played, last_played_at, cover_url)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [data.externalId, data.title, data.genre, data.platform, data.status, data.hoursPlayed, data.lastPlayedAt, data.coverUrl],
    );
    return game as Game;
  }

  updateStatus(id: number, status: GameStatus): Promise<Game | undefined> {
    return this.one('UPDATE games SET status = $2 WHERE id = $1 RETURNING *', [id, status]);
  }

  updatePlaytime(id: number, { hoursPlayed, lastPlayedAt }: Playtime): Promise<Game | undefined> {
    return this.one('UPDATE games SET hours_played = $2, last_played_at = $3 WHERE id = $1 RETURNING *', [
      id,
      hoursPlayed,
      lastPlayedAt,
    ]);
  }

  private async one(text: string, params: unknown[]): Promise<Game | undefined> {
    const [row] = await this.query(text, params);
    return row ? toGame(row) : undefined;
  }

  private async query(text: string, params: unknown[]): Promise<Record<string, unknown>[]> {
    await this.ensureSchema();
    return (await this.db.query(text, params)).rows;
  }

  private ensureSchema(): Promise<void> {
    this.schema ??= this.db.query(CREATE_TABLE).then(
      () => undefined,
      (error) => {
        this.schema = undefined; // tenta de novo na próxima chamada (ex.: banco acordando)
        throw error;
      },
    );
    return this.schema;
  }
}
