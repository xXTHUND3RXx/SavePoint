import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ApiError, type GamesApi } from '../src/api/games';
import { App } from '../src/App';
import type { Game } from '../src/types';

function makeGame(overrides: Partial<Game> = {}): Game {
  return { id: 1, externalId: 100, title: 'Hollow Knight', genre: 'Metroidvania', platform: 'PC',
    status: 'BACKLOG', hoursPlayed: 0, coverUrl: '', ...overrides };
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
    importSteam: vi.fn(async () => {
      games.push(makeGame({ id: games.length + 1, title: 'Portal 2', platform: 'PC (Steam)' }));
      return { imported: 1, updated: 0, unchanged: 0, skipped: ['Jogo Obscuro'] };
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
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar jogo' }));
    expect(api.create).toHaveBeenCalledWith(expect.objectContaining({ title: 'Hades', externalId: 113112, hoursPlayed: 0 }));
    expect(await screen.findByRole('article', { name: 'Hades' })).toBeInTheDocument();
  });

  it('mostra a mensagem de erro da API', async () => {
    const api = fakeApi([]);
    api.list = vi.fn().mockRejectedValue(new ApiError('Não foi possível conectar à API. O backend está rodando?', 0));
    render(<App api={api} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('backend está rodando');
  });

  it('importa da Steam, mostra o resumo e atualiza a lista', async () => {
    const api = fakeApi([]);
    render(<App api={api} />);
    await screen.findByText(/Nenhum jogo encontrado/);
    await userEvent.click(screen.getByRole('button', { name: 'Importar da Steam' }));
    await userEvent.type(screen.getByLabelText(/SteamID64/), ' meu_perfil ');
    await userEvent.click(screen.getByRole('button', { name: 'Importar' }));

    expect(api.importSteam).toHaveBeenCalledWith('meu_perfil');
    expect(await screen.findByRole('status')).toHaveTextContent('1 importados');
    expect(screen.getByText('1 não reconhecidos pela IGDB')).toBeInTheDocument();
    expect(await screen.findByRole('article', { name: 'Portal 2' })).toBeInTheDocument();
  });

  it('mostra o erro quando a importação da Steam falha', async () => {
    const api = fakeApi([]);
    api.importSteam = vi.fn().mockRejectedValue(new ApiError('Nenhum jogo encontrado. Deixe o perfil público.', 422));
    render(<App api={api} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Importar da Steam' }));
    await userEvent.type(screen.getByLabelText(/SteamID64/), '76561198000000000');
    await userEvent.click(screen.getByRole('button', { name: 'Importar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('perfil público');
  });
});
