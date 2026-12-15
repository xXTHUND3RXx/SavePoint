import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ApiError, type GamesApi } from '../src/api/games';
import { App } from '../src/App';
import type { Game } from '../src/types';

function makeGame(overrides: Partial<Game> = {}): Game {
  return { id: 1, externalId: 100, title: 'Hollow Knight', genre: 'Metroidvania', platform: 'PC',
    status: 'BACKLOG', hoursPlayed: 0, lastPlayedAt: null, coverUrl: '', ...overrides };
}

function fakeApi(initial: Game[]): GamesApi {
  let games = [...initial];
  return {
    list: vi.fn(async (filters = {}) => {
      const data = games.filter((g) => (!filters.status || g.status === filters.status)
        && (!filters.platform || g.platform.toLowerCase() === filters.platform.toLowerCase()));
      return { data, total: data.length };
    }),
    create: vi.fn(async (input) => {
      const game = makeGame({ ...input, id: games.length + 1 });
      games.push(game);
      return game;
    }),
    updateStatus: vi.fn(async (id, status) => {
      games = games.map((g) => (g.id === id ? { ...g, status } : g));
      return games.find((g) => g.id === id)!;
    }),
  };
}

describe('App', () => {
  it('lista os jogos da biblioteca', async () => {
    render(<App api={fakeApi([makeGame(), makeGame({ id: 2, title: 'Celeste' })])} />);
    expect(await screen.findByRole('article', { name: 'Hollow Knight' })).toBeInTheDocument();
    expect(screen.getByRole('article', { name: 'Celeste' })).toBeInTheDocument();
    expect(screen.getByText('2 jogos')).toBeInTheDocument();
  });

  it('mostra a última vez que jogou ou "Nunca jogou"', async () => {
    render(<App api={fakeApi([
      makeGame({ lastPlayedAt: '2026-12-01T15:00:00.000Z' }),
      makeGame({ id: 2, title: 'Celeste' }),
    ])} />);

    const played = await screen.findByRole('article', { name: 'Hollow Knight' });
    expect(within(played).getByText(/^Jogou em 1 de dez\.? de 2026$/)).toBeInTheDocument();
    expect(within(screen.getByRole('article', { name: 'Celeste' })).getByText('Nunca jogou')).toBeInTheDocument();
  });

  it('filtra por status ao clicar na aba', async () => {
    const api = fakeApi([makeGame(), makeGame({ id: 2, title: 'Celeste', status: 'COMPLETED' })]);
    render(<App api={api} />);
    await screen.findByText('2 jogos');
    await userEvent.click(screen.getByRole('button', { name: 'Concluído' }));
    expect(await screen.findByText('1 jogo')).toBeInTheDocument();
    expect(screen.queryByRole('article', { name: 'Hollow Knight' })).not.toBeInTheDocument();
    expect(api.list).toHaveBeenLastCalledWith({ status: 'COMPLETED' });
  });

  it('atualiza o status de um jogo', async () => {
    const api = fakeApi([makeGame()]);
    render(<App api={api} />);
    const card = await screen.findByRole('article', { name: 'Hollow Knight' });
    await userEvent.selectOptions(within(card).getByRole('combobox'), 'PLAYING');
    expect(api.updateStatus).toHaveBeenCalledWith(1, 'PLAYING');
    expect(await within(card).findByDisplayValue('Jogando')).toBeInTheDocument();
  });

  it('cadastra um novo jogo pelo formulário', async () => {
    const api = fakeApi([]);
    render(<App api={api} />);
    expect(await screen.findByText(/Nenhum jogo encontrado/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '+ Novo jogo' }));
    await userEvent.type(screen.getByLabelText('Título'), 'Hades');
    await userEvent.type(screen.getByLabelText('Gênero'), 'Roguelike');
    await userEvent.type(screen.getByLabelText('Plataforma'), 'Switch');
    await userEvent.type(screen.getByLabelText('ID na IGDB'), '113112');
    await userEvent.type(screen.getByLabelText('Última vez que jogou'), '2026-11-20');
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar jogo' }));
    expect(api.create).toHaveBeenCalledWith(expect.objectContaining({ title: 'Hades', externalId: 113112, hoursPlayed: 0, lastPlayedAt: '2026-11-20' }));
    expect(await screen.findByRole('article', { name: 'Hades' })).toBeInTheDocument();
  });

  it('mostra a mensagem de erro da API', async () => {
    const api = fakeApi([]);
    api.list = vi.fn().mockRejectedValue(new ApiError('Não foi possível conectar à API. O backend está rodando?', 0));
    render(<App api={api} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('backend está rodando');
  });

  it('tem um único botão que leva ao login com a Steam', async () => {
    render(<App api={fakeApi([])} />);
    const login = await screen.findByRole('link', { name: 'Entrar com a Steam' });
    expect(login).toHaveAttribute('href', '/api/auth/steam');
    expect(screen.queryByLabelText(/SteamID/)).not.toBeInTheDocument();
  });

  it('mostra o resumo da importação ao voltar do login e limpa a URL', async () => {
    window.history.replaceState(null, '', '/?steam=ok&imported=12&updated=3&unchanged=5&skipped=2');
    render(<App api={fakeApi([makeGame()])} />);

    expect(await screen.findByRole('status')).toHaveTextContent('12 importados · 3 atualizados · 5 sem mudanças');
    expect(screen.getByText(/2 não reconhecidos pela IGDB/)).toBeInTheDocument();
    expect(window.location.search).toBe('');
  });

  it('mostra a mensagem de erro ao voltar do login com falha', async () => {
    window.history.replaceState(null, '', '/?steam=error&message=Nenhum+jogo+encontrado.+Deixe+o+perfil+p%C3%BAblico.');
    render(<App api={fakeApi([])} />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Nenhum jogo encontrado. Deixe o perfil público.');
  });
});
