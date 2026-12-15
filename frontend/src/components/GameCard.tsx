import type { Game, GameStatus } from '../types';
import { GAME_STATUSES, STATUS_LABELS } from '../types';

/** Data por extenso curto, ex.: 1 de dez. de 2026. */
function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' });
}

interface Props {
  game: Game;
  onStatusChange: (id: number, status: GameStatus) => void;
  busy?: boolean;
}

export function GameCard({ game, onStatusChange, busy = false }: Props) {
  return (
    <article className={`card status-${game.status.toLowerCase()}`} aria-label={game.title}>
      {game.coverUrl ? (
        <img className="cover" src={game.coverUrl} alt={`Capa de ${game.title}`} loading="lazy" />
      ) : (
        <div className="cover cover-empty" aria-hidden="true">
          {game.title.charAt(0).toUpperCase()}
        </div>
      )}
      <div className="card-body">
        <h3>{game.title}</h3>
        <p className="meta">
          {game.genre} · {game.platform}
        </p>
        <p className="meta">{game.hoursPlayed} h jogadas</p>
        <p className="meta">
          {game.lastPlayedAt ? `Jogou em ${formatDate(game.lastPlayedAt)}` : 'Nunca jogou'}
        </p>
        <label className="status-select">
          <span className="sr-only">Status de {game.title}</span>
          <select
            value={game.status}
            disabled={busy}
            onChange={(e) => onStatusChange(game.id, e.target.value as GameStatus)}
          >
            {GAME_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </label>
      </div>
    </article>
  );
}
