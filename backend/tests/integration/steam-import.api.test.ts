import request from 'supertest';
import { createApp } from '../../src/app';
import { InMemoryGameRepository } from '../../src/repositories/in-memory-game.repository';
import { SteamImportService } from '../../src/services/steam-import.service';
import { FakeCoverProvider, FakeGameCatalog, FakeSteamLibraryProvider, silentLogger, STEAM_ID } from '../helpers/fakes';

function buildApp(withSteam = true) {
  const repository = new InMemoryGameRepository();
  const steam = new FakeSteamLibraryProvider({
    [STEAM_ID]: [
      { appId: 620, name: 'Portal 2', playtimeMinutes: 120, lastPlayedAt: new Date() },
      { appId: 999, name: 'Jogo Obscuro', playtimeMinutes: 0, lastPlayedAt: null },
    ],
  });
  const catalog = new FakeGameCatalog({ 620: { externalId: 72, genre: 'Puzzle', coverUrl: null } });
  const app = createApp({
    gameRepository: repository,
    coverProvider: new FakeCoverProvider(),
    logger: silentLogger,
    steamImportService: withSteam ? new SteamImportService(steam, catalog, repository) : undefined,
  });
  return app;
}

describe('POST /games/import/steam', () => {
  it('importa a biblioteca e o resultado aparece em GET /games', async () => {
    const app = buildApp();

    const response = await request(app).post('/games/import/steam').send({ steamId: STEAM_ID });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ data: { imported: 1, updated: 0, unchanged: 0, skipped: ['Jogo Obscuro'] } });

    const list = await request(app).get('/games?platform=pc (steam)');
    expect(list.body.total).toBe(1);
    expect(list.body.data[0]).toMatchObject({ title: 'Portal 2', status: 'PLAYING', hoursPlayed: 2 });
  });

  it('é idempotente ao importar duas vezes', async () => {
    const app = buildApp();
    await request(app).post('/games/import/steam').send({ steamId: STEAM_ID });

    const second = await request(app).post('/games/import/steam').send({ steamId: STEAM_ID });

    expect(second.body.data).toMatchObject({ imported: 0, unchanged: 1 });
  });

  it('responde 400 com steamId inválido', async () => {
    const response = await request(buildApp()).post('/games/import/steam').send({ steamId: '!!' });
    expect(response.status).toBe(400);
    expect(response.body.error.details).toHaveLength(1);
  });

  it('responde 404 para perfil inexistente', async () => {
    const response = await request(buildApp()).post('/games/import/steam').send({ steamId: 'ninguem' });
    expect(response.status).toBe(404);
  });

  it('responde 422 quando a conta não mostra jogos', async () => {
    const response = await request(buildApp()).post('/games/import/steam').send({ steamId: '76561198111111111' });
    expect(response.status).toBe(422);
    expect(response.body.error.message).toMatch(/públicos/);
  });

  it('responde 503 quando a importação não está configurada', async () => {
    const response = await request(buildApp(false)).post('/games/import/steam').send({ steamId: STEAM_ID });
    expect(response.status).toBe(503);
    expect(response.body.error.message).toMatch(/STEAM_API_KEY/);
  });
});
