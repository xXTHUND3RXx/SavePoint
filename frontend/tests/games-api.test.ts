import { describe, expect, it, vi } from 'vitest';
import { ApiError, createGamesApi } from '../src/api/games';

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

describe('createGamesApi', () => {
  it('monta a query string com status e plataforma', async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse(200, { data: [], total: 0 }));
    await createGamesApi('/api', fetchFn).list({ status: 'PLAYING', platform: ' PC ' });
    expect(fetchFn.mock.calls[0][0]).toBe('/api/games?status=PLAYING&platform=PC');
  });

  it('não envia filtros vazios', async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse(200, { data: [], total: 0 }));
    await createGamesApi('/api', fetchFn).list({ platform: '  ' });
    expect(fetchFn.mock.calls[0][0]).toBe('/api/games');
  });

  it('envia PATCH com o novo status e devolve o jogo', async () => {
    const game = { id: 1, status: 'COMPLETED' };
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse(200, { data: game }));
    const result = await createGamesApi('/api', fetchFn).updateStatus(1, 'COMPLETED');
    expect(result).toEqual(game);
    expect(fetchFn).toHaveBeenCalledWith('/api/games/1/status', expect.objectContaining({
      method: 'PATCH', body: JSON.stringify({ status: 'COMPLETED' }),
    }));
  });

  it('converte o erro da API em ApiError com detalhes', async () => {
    const fetchFn = vi.fn().mockResolvedValue(
      jsonResponse(400, { error: { message: 'Dados inválidos.', details: ['"title" é obrigatório.'] } }),
    );
    const error = await createGamesApi('/api', fetchFn).create({} as never).catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(400);
    expect(error.details).toEqual(['"title" é obrigatório.']);
  });

  it('avisa quando o backend está fora do ar', async () => {
    const fetchFn = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(createGamesApi('/api', fetchFn).list()).rejects.toThrow(/backend está rodando/);
  });

  it('envia o steamId e devolve o resumo da importação', async () => {
    const summary = { imported: 2, updated: 1, unchanged: 0, skipped: [] };
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse(200, { data: summary }));

    const result = await createGamesApi('/api', fetchFn).importSteam('meu_perfil');

    expect(result).toEqual(summary);
    expect(fetchFn).toHaveBeenCalledWith('/api/games/import/steam', expect.objectContaining({
      method: 'POST', body: JSON.stringify({ steamId: 'meu_perfil' }),
    }));
  });
});
