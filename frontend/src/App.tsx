import { useCallback, useEffect, useMemo, useState } from 'react';
import { ApiError, createGamesApi, type GamesApi } from './api/games';
import { Filters } from './components/Filters';
import { GameCard } from './components/GameCard';
import { GameForm } from './components/GameForm';
import { SteamImport } from './components/SteamImport';
import type { Game, GameFilters, GameStatus, NewGameInput } from './types';

interface Props {
  api?: GamesApi;
}

function describe(error: unknown): string {
  if (error instanceof ApiError) return [error.message, ...error.details].join(' ');
  return 'Erro inesperado.';
}

export function App({ api: injected }: Props) {
  const api = useMemo(() => injected ?? createGamesApi(), [injected]);
  const [games, setGames] = useState<Game[]>([]);
  const [filters, setFilters] = useState<GameFilters>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [showSteam, setShowSteam] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.list(filters);
      setGames(data);
      setError(null);
    } catch (e) {
      setError(describe(e));
    } finally {
      setLoading(false);
    }
  }, [api, filters]);

  useEffect(() => {
    const timer = setTimeout(load, filters.platform ? 250 : 0);
    return () => clearTimeout(timer);
  }, [load, filters.platform]);

  async function handleCreate(input: NewGameInput) {
    try {
      await api.create(input);
      setError(null);
      setShowForm(false);
      await load();
    } catch (e) {
      setError(describe(e));
      throw e;
    }
  }

  async function handleSteamImport(steamId: string) {
    const result = await api.importSteam(steamId);
    await load();
    return result;
  }

  async function handleStatusChange(id: number, status: GameStatus) {
    setBusyId(id);
    try {
      await api.updateStatus(id, status);
      await load();
    } catch (e) {
      setError(describe(e));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="app">
      <header>
        <h1>SavePoint</h1>
        <div className="actions">
          <button type="button" className="secondary" onClick={() => setShowSteam((v) => !v)}>
            {showSteam ? 'Fechar Steam' : 'Importar da Steam'}
          </button>
          <button type="button" onClick={() => setShowForm((v) => !v)}>
            {showForm ? 'Fechar' : '+ Novo jogo'}
          </button>
        </div>
      </header>

      {showSteam && <SteamImport onImport={handleSteamImport} />}

      {showForm && <GameForm onSubmit={handleCreate} />}
      {error && <p role="alert" className="error">{error}</p>}

      <Filters value={filters} onChange={setFilters} />

      <p className="total" aria-live="polite">
        {loading ? 'Carregando…' : `${games.length} ${games.length === 1 ? 'jogo' : 'jogos'}`}
      </p>

      {!loading && games.length === 0 && !error ? (
        <p className="empty">Nenhum jogo encontrado. Que tal adicionar o primeiro?</p>
      ) : (
        <section className="grid">
          {games.map((g) => (
            <GameCard key={g.id} game={g} onStatusChange={handleStatusChange} busy={busyId === g.id} />
          ))}
        </section>
      )}
    </div>
  );
}
