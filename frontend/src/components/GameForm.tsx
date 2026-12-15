import { useState, type FormEvent } from 'react';
import type { GameStatus, NewGameInput } from '../types';
import { GAME_STATUSES, STATUS_LABELS } from '../types';

interface Props {
  onSubmit: (input: NewGameInput) => Promise<void>;
}

const EMPTY = { externalId: '', title: '', genre: '', platform: '', status: 'BACKLOG' as GameStatus, hoursPlayed: '0', lastPlayedAt: '', coverUrl: '' };

export function GameForm({ onSubmit }: Props) {
  const [fields, setFields] = useState(EMPTY);
  const [submitting, setSubmitting] = useState(false);

  const set = (name: keyof typeof EMPTY) => (e: { target: { value: string } }) =>
    setFields((f) => ({ ...f, [name]: e.target.value }));

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await onSubmit({
        externalId: Number(fields.externalId),
        title: fields.title,
        genre: fields.genre,
        platform: fields.platform,
        status: fields.status,
        hoursPlayed: Number(fields.hoursPlayed),
        ...(fields.lastPlayedAt ? { lastPlayedAt: fields.lastPlayedAt } : {}),
        ...(fields.coverUrl.trim() ? { coverUrl: fields.coverUrl.trim() } : {}),
      });
      setFields(EMPTY);
    } catch {
      // O erro é exibido pelo componente pai; mantém os campos para correção.
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="game-form" onSubmit={handleSubmit} aria-label="Adicionar jogo">
      <label>Título<input required value={fields.title} onChange={set('title')} /></label>
      <label>Gênero<input required value={fields.genre} onChange={set('genre')} /></label>
      <label>Plataforma<input required value={fields.platform} onChange={set('platform')} /></label>
      <label>ID na IGDB<input required type="number" min="1" step="1" value={fields.externalId} onChange={set('externalId')} /></label>
      <label>Status
        <select value={fields.status} onChange={set('status')}>
          {GAME_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
        </select>
      </label>
      <label>Horas jogadas<input type="number" min="0" step="0.5" value={fields.hoursPlayed} onChange={set('hoursPlayed')} /></label>
      <label>Última vez que jogou<input type="date" value={fields.lastPlayedAt} onChange={set('lastPlayedAt')} /></label>
      <label className="wide">URL da capa (opcional, senão busca na IGDB)<input type="url" value={fields.coverUrl} onChange={set('coverUrl')} /></label>
      <button type="submit" disabled={submitting}>{submitting ? 'Salvando…' : 'Adicionar jogo'}</button>
    </form>
  );
}
