import { PGlite } from '@electric-sql/pglite';
import { GameStatus } from '../../src/models/game';
import { PostgresGameRepository } from '../../src/repositories/postgres-game.repository';
import { makeGame } from '../helpers/fakes';

describe('PostgresGameRepository (PGlite, Postgres real em memória)', () => {
  let db: PGlite;
  let repository: PostgresGameRepository;

  const newGame = (overrides = {}) => {
    const { id: _id, ...data } = makeGame(overrides);
    return data;
  };

  beforeEach(() => {
    db = new PGlite();
    repository = new PostgresGameRepository(db);
  });

  afterEach(async () => {
    await db.close();
  });

  it('cria a tabela sozinho e começa vazio', async () => {
    expect(await repository.findAll()).toEqual([]);
  });

  it('cadastra com ids sequenciais e devolve todos os campos', async () => {
    const first = await repository.create(
      newGame({ title: 'Hades', hoursPlayed: 12.5, lastPlayedAt: '2026-12-01T10:00:00.000Z', coverUrl: 'https://x/c.jpg' }),
    );
    const second = await repository.create(newGame({ title: 'Celeste' }));

    expect(first).toEqual({
      id: 1, externalId: 1942, title: 'Hades', genre: 'RPG', platform: 'PC',
      status: GameStatus.BACKLOG, hoursPlayed: 12.5, lastPlayedAt: '2026-12-01T10:00:00.000Z', coverUrl: 'https://x/c.jpg',
    });
    expect(second.id).toBe(2);
    expect(second.lastPlayedAt).toBeNull();
    expect((await repository.findAll()).map((g) => g.title)).toEqual(['Hades', 'Celeste']);
  });

  it('filtra por status, por plataforma sem diferenciar maiúsculas e pelos dois juntos', async () => {
    await repository.create(newGame({ title: 'Hades', platform: 'Switch', status: GameStatus.COMPLETED }));
    await repository.create(newGame({ title: 'Elden Ring', platform: 'PC', status: GameStatus.PLAYING }));
    await repository.create(newGame({ title: 'Celeste', platform: 'PC', status: GameStatus.PAUSED }));

    const titles = async (filters = {}) => (await repository.findAll(filters)).map((g) => g.title);

    expect(await titles({ status: GameStatus.PAUSED })).toEqual(['Celeste']);
    expect(await titles({ platform: 'pc' })).toEqual(['Elden Ring', 'Celeste']);
    expect(await titles({ platform: ' PC ', status: GameStatus.PLAYING })).toEqual(['Elden Ring']);
    expect(await titles({ platform: 'PS5' })).toEqual([]);
  });

  it('encontra por id e por id da IGDB; undefined quando não existe', async () => {
    const created = await repository.create(newGame({ externalId: 77 }));

    expect(await repository.findById(created.id)).toEqual(created);
    expect((await repository.findByExternalId(77))?.id).toBe(created.id);
    expect(await repository.findById(99)).toBeUndefined();
    expect(await repository.findByExternalId(78)).toBeUndefined();
  });

  it('atualiza o status e devolve o jogo atualizado', async () => {
    const created = await repository.create(newGame());

    const updated = await repository.updateStatus(created.id, GameStatus.COMPLETED);

    expect(updated).toMatchObject({ id: created.id, status: GameStatus.COMPLETED });
    expect((await repository.findById(created.id))?.status).toBe(GameStatus.COMPLETED);
    expect(await repository.updateStatus(99, GameStatus.PLAYING)).toBeUndefined();
  });

  it('atualiza horas e última vez jogada sem mexer no status', async () => {
    const created = await repository.create(newGame({ status: GameStatus.COMPLETED }));

    const updated = await repository.updatePlaytime(created.id, {
      hoursPlayed: 8.5,
      lastPlayedAt: '2026-11-20T00:00:00.000Z',
    });

    expect(updated).toMatchObject({ hoursPlayed: 8.5, lastPlayedAt: '2026-11-20T00:00:00.000Z', status: GameStatus.COMPLETED });
    expect(await repository.updatePlaytime(99, { hoursPlayed: 1, lastPlayedAt: null })).toBeUndefined();
  });

  it('não perde jogos em cadastros simultâneos', async () => {
    await Promise.all(Array.from({ length: 10 }, (_, i) => repository.create(newGame({ title: `Jogo ${i}` }))));

    expect(await repository.findAll()).toHaveLength(10);
  });

  it('mantém os dados entre instâncias do repositório (mesmo banco)', async () => {
    await repository.create(newGame({ title: 'Hades' }));

    const reopened = new PostgresGameRepository(db);

    expect((await reopened.findAll()).map((g) => g.title)).toEqual(['Hades']);
  });

  it('repete a criação da tabela se a primeira tentativa falhar', async () => {
    let calls = 0;
    const flaky = {
      query: async (text: string, params?: unknown[]) => {
        if (text.includes('CREATE TABLE') && calls++ === 0) throw new Error('banco acordando');
        return db.query(text, params);
      },
    };
    const flakyRepository = new PostgresGameRepository(flaky as never);

    await expect(flakyRepository.findAll()).rejects.toThrow('banco acordando');
    expect(await flakyRepository.findAll()).toEqual([]);
  });
});
