import { loadConfig } from '../../src/config/env';

describe('loadConfig (deploy)', () => {
  it('em desenvolvimento a senha é opcional', () => {
    const config = loadConfig({});

    expect(config).toMatchObject({ accessPassword: null, isProduction: false, appUrl: 'http://localhost:5173' });
  });

  it('lê a senha de acesso', () => {
    expect(loadConfig({ ACCESS_PASSWORD: 'abc' }).accessPassword).toBe('abc');
  });

  it('reconhece produção por NODE_ENV ou pelo Railway', () => {
    expect(loadConfig({ NODE_ENV: 'production' }).isProduction).toBe(true);
    expect(loadConfig({ RAILWAY_ENVIRONMENT: 'production' }).isProduction).toBe(true);
    expect(loadConfig({ NODE_ENV: 'development' }).isProduction).toBe(false);
  });

  it('remove a barra final do APP_URL e aponta o frontend compilado', () => {
    const config = loadConfig({ APP_URL: 'https://savepoint.up.railway.app/' });

    expect(config.appUrl).toBe('https://savepoint.up.railway.app');
    expect(config.staticDir).toMatch(/frontend[\\/]dist$/);
  });

  it('aceita caminho absoluto em DATA_FILE (volume do Railway)', () => {
    const absolute = process.platform === 'win32' ? 'C:\\data\\games.json' : '/data/games.json';
    expect(loadConfig({ DATA_FILE: absolute }).dataFile).toBe(absolute);
  });

  it('usa DATABASE_URL (ou POSTGRES_URL da integração da Vercel) quando existe', () => {
    expect(loadConfig({}).databaseUrl).toBeNull();
    expect(loadConfig({ DATABASE_URL: 'postgres://a' }).databaseUrl).toBe('postgres://a');
    expect(loadConfig({ POSTGRES_URL: 'postgres://b' }).databaseUrl).toBe('postgres://b');
    expect(loadConfig({ DATABASE_URL: 'postgres://a', POSTGRES_URL: 'postgres://b' }).databaseUrl).toBe('postgres://a');
  });

  it('reconhece a Vercel como produção', () => {
    expect(loadConfig({ VERCEL: '1' }).isProduction).toBe(true);
  });

  it('na Vercel, usa o domínio de produção como APP_URL quando ele não é definido', () => {
    expect(loadConfig({ VERCEL_PROJECT_PRODUCTION_URL: 'savepoint.vercel.app' }).appUrl).toBe('https://savepoint.vercel.app');
    expect(
      loadConfig({ VERCEL_PROJECT_PRODUCTION_URL: 'savepoint.vercel.app', APP_URL: 'https://meu-dominio.com' }).appUrl,
    ).toBe('https://meu-dominio.com');
  });

  it('OPEN_ACCESS só vale com o texto exato "true"', () => {
    expect(loadConfig({}).openAccess).toBe(false);
    expect(loadConfig({ OPEN_ACCESS: 'true' }).openAccess).toBe(true);
    expect(loadConfig({ OPEN_ACCESS: '1' }).openAccess).toBe(false);
    expect(loadConfig({ OPEN_ACCESS: 'false' }).openAccess).toBe(false);
  });
});
