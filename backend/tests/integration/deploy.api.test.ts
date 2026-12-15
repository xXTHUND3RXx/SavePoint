import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { createApp } from '../../src/app';
import { InMemoryGameRepository } from '../../src/repositories/in-memory-game.repository';
import { FakeCoverProvider, silentLogger } from '../helpers/fakes';

const basic = (user: string, password: string) =>
  `Basic ${Buffer.from(`${user}:${password}`).toString('base64')}`;

function buildApp(options: { accessPassword?: string; staticDir?: string } = {}) {
  return createApp({
    gameRepository: new InMemoryGameRepository(),
    coverProvider: new FakeCoverProvider(),
    logger: silentLogger,
    ...options,
  });
}

describe('prefixo /api', () => {
  it('responde às mesmas rotas na raiz e sob /api', async () => {
    const app = buildApp();

    expect((await request(app).get('/games')).body).toEqual({ data: [], total: 0 });
    expect((await request(app).get('/api/games')).body).toEqual({ data: [], total: 0 });
    expect((await request(app).get('/api/health')).body).toEqual({ status: 'ok' });
  });

  it('o login com a Steam também fica sob /api', async () => {
    const response = await request(buildApp()).get('/api/auth/steam');
    expect(response.status).toBe(302);
  });
});

describe('senha de acesso', () => {
  const app = buildApp({ accessPassword: 'segredo:com:dois-pontos' });

  it('pede a senha com o desafio Basic quando não há credenciais', async () => {
    const response = await request(app).get('/api/games');

    expect(response.status).toBe(401);
    expect(response.headers['www-authenticate']).toMatch(/^Basic realm="SavePoint"/);
  });

  it('aceita a senha correta com qualquer usuário, inclusive com ":" na senha', async () => {
    const response = await request(app)
      .get('/api/games')
      .set('Authorization', basic('qualquer', 'segredo:com:dois-pontos'));

    expect(response.status).toBe(200);
  });

  it.each([
    ['senha errada', basic('eu', 'errada')],
    ['senha vazia', basic('eu', '')],
    ['esquema diferente', 'Bearer segredo:com:dois-pontos'],
    ['lixo', 'Basic ###'],
  ])('rejeita %s', async (_caso, header) => {
    const response = await request(app).get('/games').set('Authorization', header);
    expect(response.status).toBe(401);
  });

  it('protege também escrita e o login da Steam', async () => {
    expect((await request(app).post('/games').send({})).status).toBe(401);
    expect((await request(app).get('/api/auth/steam')).status).toBe(401);
    expect((await request(app).get('/api/auth/steam/callback')).status).toBe(401);
  });

  it('deixa o /health aberto para o healthcheck da hospedagem', async () => {
    expect((await request(app).get('/health')).status).toBe(200);
    expect((await request(app).get('/api/health')).status).toBe(200);
  });

  it('sem senha configurada, nada é exigido', async () => {
    expect((await request(buildApp()).get('/games')).status).toBe(200);
  });
});

describe('frontend estático', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'savepoint-dist-'));
    await writeFile(join(dir, 'index.html'), '<html>SavePoint</html>');
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('serve o frontend compilado na raiz', async () => {
    const response = await request(buildApp({ staticDir: dir })).get('/');

    expect(response.status).toBe(200);
    expect(response.text).toContain('SavePoint');
  });

  it('a API continua funcionando ao lado do frontend', async () => {
    const response = await request(buildApp({ staticDir: dir })).get('/api/games');
    expect(response.body).toEqual({ data: [], total: 0 });
  });

  it('o frontend também fica atrás da senha', async () => {
    const app = buildApp({ staticDir: dir, accessPassword: 'x' });

    expect((await request(app).get('/')).status).toBe(401);
    expect((await request(app).get('/').set('Authorization', basic('u', 'x'))).status).toBe(200);
  });

  it('sem staticDir a raiz responde 404 em JSON', async () => {
    expect((await request(buildApp()).get('/')).status).toBe(404);
  });
});
