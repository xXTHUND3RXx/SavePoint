import { useState, type FormEvent } from 'react';
import { ApiError } from '../api/games';
import type { SteamImportResult } from '../types';

interface Props {
  onImport: (steamId: string) => Promise<SteamImportResult>;
}

export function SteamImport({ onImport }: Props) {
  const [steamId, setSteamId] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<SteamImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setResult(null);
    setError(null);
    try {
      setResult(await onImport(steamId.trim()));
    } catch (err) {
      setError(err instanceof ApiError ? [err.message, ...err.details].join(' ') : 'Erro inesperado.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="steam-import" aria-label="Importar da Steam">
      <form onSubmit={handleSubmit}>
        <label>
          SteamID64, nome do perfil ou link do perfil
          <input required value={steamId} onChange={(e) => setSteamId(e.target.value)} placeholder="76561198000000000" />
        </label>
        <button type="submit" disabled={loading}>
          {loading ? 'Importando…' : 'Importar'}
        </button>
      </form>
      <p className="hint">Os detalhes dos jogos do perfil Steam precisam estar públicos. Jogos já importados só têm as horas atualizadas.</p>

      {error && <p role="alert" className="error">{error}</p>}
      {result && (
        <div role="status" className="import-result">
          <p>
            {result.imported} importados · {result.updated} atualizados · {result.unchanged} sem mudanças
          </p>
          {result.skipped.length > 0 && (
            <details>
              <summary>{result.skipped.length} não reconhecidos pela IGDB</summary>
              <ul>{result.skipped.map((name) => <li key={name}>{name}</li>)}</ul>
            </details>
          )}
        </div>
      )}
    </section>
  );
}
