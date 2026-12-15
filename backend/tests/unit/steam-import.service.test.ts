import { GameStatus } from '../../src/models/game';
import { InMemoryGameRepository } from '../../src/repositories/in-memory-game.repository';
import { SteamImportService, SteamLibraryUnavailableError } from '../../src/services/steam-import.service';
import { SteamOwnedGame } from '../../src/services/steam-library-provider';
import { NotFoundError } from '../../src/errors/app-error';
import { FakeGameCatalog, FakeSteamLibraryProvider, makeGame, STEAM_ID } from '../helpers/fakes';

const PROFILE = { kind: 'id', value: STEAM_ID } as const;
const IGDB_COVER = 'https://images.igdb.com/igdb/image/upload/t_cover_big/co1.jpg';
const NOW = new Date('2026-12-14T12:00:00Z');
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000);

function setup(
  repository = new InMemoryGameRepository(),
  library: SteamOwnedGame[] = [
    { appId: 620, name: 'Portal 2', playtimeMinutes: 90, lastPlayedAt: daysAgo(3) },
    { appId: 70, name: 'Half-Life', playtimeMinutes: 0, lastPlayedAt: null },
    { appId: 999, name: 'Jogo Obscuro', playtimeMinutes: 30, lastPlayedAt: daysAgo(1) },
  ],
) {
  const steam = new FakeSteamLibraryProvider({ [STEAM_ID]: library }, { meu_perfil: STEAM_ID });
  const catalog = new FakeGameCatalog({
    620: { externalId: 72, genre: 'Puzzle', coverUrl: IGDB_COVER },
    70: { externalId: 51, genre: '', coverUrl: null },
  });
  return { service: new SteamImportService(steam, catalog, repository, () => NOW.getTime()), repository };
}

describe('SteamImportService', () => {
  it('importa os jogos reconhecidos com horas, última vez jogada, status e capa', async () => {
    const { service, repository } = setup();

    const result = await service.import(PROFILE);

    expect(result).toEqual({ imported: 2, updated: 0, unchanged: 0, skipped: ['Jogo Obscuro'] });
    expect(await repository.findAll()).toEqual([
      expect.objectContaining({
        externalId: 72, title: 'Portal 2', genre: 'Puzzle', platform: 'PC (Steam)',
        status: GameStatus.PLAYING, hoursPlayed: 1.5, lastPlayedAt: daysAgo(3).toISOString(), coverUrl: IGDB_COVER,
      }),
      expect.objectContaining({
        externalId: 51, title: 'Half-Life', genre: 'Não informado',
        status: GameStatus.BACKLOG, hoursPlayed: 0, lastPlayedAt: null,
        coverUrl: 'https://cdn.cloudflare.steamstatic.com/steam/apps/70/library_600x900.jpg',
      }),
    ]);
  });

  it('classifica pelo tempo desde a última vez: jogando (até 30 dias), pausado (mais) ou backlog (nunca)', async () => {
    const steam = new FakeSteamLibraryProvider({
      [STEAM_ID]: [
        { appId: 620, name: 'Portal 2', playtimeMinutes: 600, lastPlayedAt: daysAgo(30) },
        { appId: 70, name: 'Half-Life', playtimeMinutes: 600, lastPlayedAt: daysAgo(31) },
        { appId: 10, name: 'Counter-Strike', playtimeMinutes: 0, lastPlayedAt: null },
      ],
    });
    const catalog = new FakeGameCatalog({
      620: { externalId: 72, genre: 'Puzzle', coverUrl: null },
      70: { externalId: 51, genre: 'Shooter', coverUrl: null },
      10: { externalId: 5, genre: 'Shooter', coverUrl: null },
    });
    const repository = new InMemoryGameRepository();

    await new SteamImportService(steam, catalog, repository, () => NOW.getTime()).import(PROFILE);

    const byTitle = Object.fromEntries((await repository.findAll()).map((g) => [g.title, g]));
    expect(byTitle['Portal 2'].status).toBe(GameStatus.PLAYING);
    expect(byTitle['Half-Life'].status).toBe(GameStatus.PAUSED);
    expect(byTitle['Half-Life'].lastPlayedAt).toBe(daysAgo(31).toISOString());
    expect(byTitle['Counter-Strike'].status).toBe(GameStatus.BACKLOG);
  });

  it('jogo com horas mas sem data de última vez entra como "Pausado"', async () => {
    const { service, repository } = setup(new InMemoryGameRepository(), [
      { appId: 620, name: 'Portal 2', playtimeMinutes: 600, lastPlayedAt: null },
    ]);

    await service.import(PROFILE);

    expect((await repository.findAll())[0].status).toBe(GameStatus.PAUSED);
  });

  it('reimportar atualiza horas e data sem duplicar nem mudar o status do jogador', async () => {
    const repository = new InMemoryGameRepository([
      makeGame({ id: 1, externalId: 72, title: 'Portal 2', status: GameStatus.COMPLETED, hoursPlayed: 1 }),
      makeGame({ id: 2, externalId: 51, title: 'Half-Life', hoursPlayed: 0, lastPlayedAt: null }),
    ]);
    const { service } = setup(repository);

    const result = await service.import(PROFILE);

    expect(result).toEqual({ imported: 0, updated: 1, unchanged: 1, skipped: ['Jogo Obscuro'] });
    expect(await repository.findById(1)).toMatchObject({
      status: GameStatus.COMPLETED, hoursPlayed: 1.5, lastPlayedAt: daysAgo(3).toISOString(),
    });
    expect(await repository.findAll()).toHaveLength(2);
  });

  it('atualiza quando só a data de última vez mudou', async () => {
    const repository = new InMemoryGameRepository([
      makeGame({ id: 1, externalId: 72, hoursPlayed: 1.5, lastPlayedAt: daysAgo(10).toISOString() }),
    ]);
    const { service } = setup(repository, [
      { appId: 620, name: 'Portal 2', playtimeMinutes: 90, lastPlayedAt: daysAgo(3) },
    ]);

    expect(await service.import(PROFILE)).toMatchObject({ updated: 1, unchanged: 0 });
  });

  it('resolve o nome personalizado do perfil', async () => {
    const { service } = setup();
    const result = await service.import({ kind: 'vanity', value: 'meu_perfil' });
    expect(result.imported).toBe(2);
  });

  it('falha com 404 quando o nome personalizado não existe', async () => {
    const { service } = setup();
    await expect(service.import({ kind: 'vanity', value: 'ninguem' })).rejects.toThrow(NotFoundError);
  });

  it('falha com 422 quando a conta não mostra jogos (perfil privado)', async () => {
    const { service } = setup();
    const error = await service.import({ kind: 'id', value: '76561198111111111' }).catch((e) => e);
    expect(error).toBeInstanceOf(SteamLibraryUnavailableError);
    expect(error.statusCode).toBe(422);
  });

  it('não duplica quando dois appids apontam para o mesmo jogo da IGDB', async () => {
    const steam = new FakeSteamLibraryProvider({
      [STEAM_ID]: [
        { appId: 1, name: 'Jogo', playtimeMinutes: 60, lastPlayedAt: null },
        { appId: 2, name: 'Jogo (Demo)', playtimeMinutes: 120, lastPlayedAt: null },
      ],
    });
    const catalog = new FakeGameCatalog({
      1: { externalId: 7, genre: 'RPG', coverUrl: null },
      2: { externalId: 7, genre: 'RPG', coverUrl: null },
    });
    const repository = new InMemoryGameRepository();

    const result = await new SteamImportService(steam, catalog, repository).import(PROFILE);

    expect(result).toMatchObject({ imported: 1, updated: 1 });
    expect(await repository.findAll()).toHaveLength(1);
  });
});
