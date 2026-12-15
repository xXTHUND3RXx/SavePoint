import { useEffect, useState } from 'react';

/** Rota do backend (via proxy) que inicia o login com a Steam. */
export const STEAM_LOGIN_URL = '/api/auth/steam';

type Outcome =
  | { kind: 'ok'; imported: number; updated: number; unchanged: number; skipped: number }
  | { kind: 'error'; message: string };

/** Lê o resultado que o backend deixa na URL ao voltar do login da Steam. */
function readOutcome(search: string): Outcome | null {
  const params = new URLSearchParams(search);
  const steam = params.get('steam');
  if (steam === 'error') return { kind: 'error', message: params.get('message') || 'Não foi possível entrar com a Steam.' };
  if (steam !== 'ok') return null;

  const count = (name: string) => Number(params.get(name)) || 0;
  return { kind: 'ok', imported: count('imported'), updated: count('updated'), unchanged: count('unchanged'), skipped: count('skipped') };
}

export function SteamImport() {
  const [outcome] = useState(() => readOutcome(window.location.search));

  // Limpa a URL para que um F5 não mostre o resultado de novo.
  useEffect(() => {
    if (outcome) window.history.replaceState(null, '', window.location.pathname);
  }, [outcome]);

  return (
    <section className="steam-import" aria-label="Steam">
      <div className="steam-sync">
        <a className="button" href={STEAM_LOGIN_URL}>
          Entrar com a Steam
        </a>
        <span className="hint">Importa sua biblioteca. Os detalhes dos jogos do perfil precisam estar públicos.</span>
      </div>

      {outcome?.kind === 'error' && <p role="alert" className="error">{outcome.message}</p>}
      {outcome?.kind === 'ok' && (
        <div role="status" className="import-result">
          <p>
            {outcome.imported} importados · {outcome.updated} atualizados · {outcome.unchanged} sem mudanças
          </p>
          {outcome.skipped > 0 && <p className="hint">{outcome.skipped} não reconhecidos pela IGDB (não importados).</p>}
        </div>
      )}
    </section>
  );
}
