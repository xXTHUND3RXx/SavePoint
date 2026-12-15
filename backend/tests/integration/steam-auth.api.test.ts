import request from 'supertest';
import { createApp } from '../../src/app';
import { InMemoryGameRepository } from '../../src/repositories/in-memory-game.repository';
import { STEAM_OPENID_URL, SteamAuthService } from '../../src/services/steam-auth.service';
import { SteamImportService } from '../../src/services/steam-import.service';
import { FakeCoverProvider, FakeGameCatalog, FakeSteamLibraryProvider, silentLogger, STEAM_ID } from '../helpers/fakes';

const APP_URL = 'http://localhost:5173';
const CALLBACK = `${APP_URL}/api/auth/steam/callback`;

function buildApp(options: { configured?: boolean; steamAnswer?: string } = {}) {
  const { configured = true, steamAnswer = 'is_valid:true\n' } = options;
  const repository = new InMemoryGameRepository();
  const library = new FakeSteamLibraryProvider({
    [STEAM_ID]: [
      { appId: 620, name: 'Portal 2', playtimeMinutes: 120, lastPlayedAt: new Date() },
      { appId: 999, name: 'Jogo Obscuro', playtimeMinutes: 0, lastPlayedAt: null },
    ],
  });
  const catalog = new FakeGameCatalog({ 620: { externalId: 72, genre: 'Puzzle', coverUrl: null } });
  const fetchFn = jest.fn().mockImplementation(async () => new Response(steamAnswer));

  const app = createApp({
    gameRepository: repository,
    coverProvider: new FakeCoverProvider(),
    logger: silentLogger,
    appUrl: APP_URL,
    steamImportService: configured ? new SteamImportService(library, catalog, repository) : undefined,
    steamAuthService: configured
      ? (new SteamAuthService(CALLBACK, APP_URL, fetchFn as unknown as typeof fetch))
      : undefined,
  });
  return { app, repository, fetchFn };
}

function steamReturn(overrides: Record<string, string> = {}): Record<string, string> {
  return {
    'openid.ns': 'http://specs.openid.net/auth/2.0',
    'openid.mode': 'id_res',
    'openid.op_endpoint': STEAM_OPENID_URL,
    'openid.claimed_id': `https://steamcommunity.com/openid/id/${STEAM_ID}`,
    'openid.identity': `https://steamcommunity.com/openid/id/${STEAM_ID}`,
    'openid.return_to': CALLBACK,
    'openid.sig': 'assinatura',
    ...overrides,
  };
}

function redirectParams(location: string): URLSearchParams {
  const url = new URL(location);
  expect(url.origin).toBe(APP_URL);
  return url.searchParams;
}

describe('login com a Steam', () => {
  describe('GET /auth/steam', () => {
    it('redireciona para o login da Steam', async () => {
      const response = await request(buildApp().app).get('/auth/steam');

      expect(response.status).toBe(302);
      expect(response.headers.location).toMatch(new RegExp(`^${STEAM_OPENID_URL}\\?`));
      expect(new URL(response.headers.location).searchParams.get('openid.return_to')).toBe(CALLBACK);
    });

    it('volta ao frontend com erro quando não está configurado', async () => {
      const response = await request(buildApp({ configured: false }).app).get('/auth/steam');

      expect(response.status).toBe(302);
      const params = redirectParams(response.headers.location);
      expect(params.get('steam')).toBe('error');
      expect(params.get('message')).toMatch(/STEAM_API_KEY/);
    });
  });

  describe('GET /auth/steam/callback', () => {
    it('confirma o login, importa a biblioteca e volta ao frontend com o resumo', async () => {
      const { app, repository } = buildApp();

      const response = await request(app).get('/auth/steam/callback').query(steamReturn());

      expect(response.status).toBe(302);
      const params = redirectParams(response.headers.location);
      expect(Object.fromEntries(params)).toEqual({
        steam: 'ok', imported: '1', updated: '0', unchanged: '0', skipped: '1',
      });
      expect(await repository.findAll()).toEqual([
        expect.objectContaining({ title: 'Portal 2', platform: 'PC (Steam)', hoursPlayed: 2 }),
      ]);
    });

    it('não importa nada quando a Steam não confirma o login', async () => {
      const { app, repository } = buildApp({ steamAnswer: 'is_valid:false\n' });

      const response = await request(app).get('/auth/steam/callback').query(steamReturn());

      expect(redirectParams(response.headers.location).get('steam')).toBe('error');
      expect(await repository.findAll()).toEqual([]);
    });

    it('volta ao frontend com erro quando o login é cancelado', async () => {
      const response = await request(buildApp().app)
        .get('/auth/steam/callback')
        .query({ 'openid.mode': 'cancel' });

      const params = redirectParams(response.headers.location);
      expect(params.get('steam')).toBe('error');
      expect(params.get('message')).toMatch(/cancelado/);
    });

    it('volta ao frontend com erro quando a conta não mostra jogos (perfil privado)', async () => {
      const claimed = 'https://steamcommunity.com/openid/id/76561198111111111';
      const response = await request(buildApp().app)
        .get('/auth/steam/callback')
        .query(steamReturn({ 'openid.claimed_id': claimed, 'openid.identity': claimed }));

      const params = redirectParams(response.headers.location);
      expect(params.get('steam')).toBe('error');
      expect(params.get('message')).toMatch(/públicos/);
    });

    it('rejeita chamada sem parâmetros do OpenID', async () => {
      const response = await request(buildApp().app).get('/auth/steam/callback');
      expect(redirectParams(response.headers.location).get('steam')).toBe('error');
    });
  });
});
