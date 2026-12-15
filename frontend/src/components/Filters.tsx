import type { GameFilters, GameStatus } from '../types';
import { GAME_STATUSES, STATUS_LABELS } from '../types';

interface Props {
  value: GameFilters;
  onChange: (filters: GameFilters) => void;
}

export function Filters({ value, onChange }: Props) {
  return (
    <div className="filters" role="search">
      <div className="tabs" role="group" aria-label="Filtrar por status">
        <button type="button" aria-pressed={!value.status} onClick={() => onChange({ ...value, status: undefined })}>
          Todos
        </button>
        {GAME_STATUSES.map((s: GameStatus) => (
          <button key={s} type="button" aria-pressed={value.status === s} onClick={() => onChange({ ...value, status: s })}>
            {STATUS_LABELS[s]}
          </button>
        ))}
      </div>
      <label>
        <span className="sr-only">Filtrar por plataforma</span>
        <input
          type="search"
          placeholder="Plataforma (ex.: PC)"
          value={value.platform ?? ''}
          onChange={(e) => onChange({ ...value, platform: e.target.value || undefined })}
        />
      </label>
    </div>
  );
}
