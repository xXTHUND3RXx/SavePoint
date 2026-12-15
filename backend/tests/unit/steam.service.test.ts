import { SteamError, SteamService } from '../../src/services/steam.service';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

describe('SteamService', () => {
  it('lista os jogos da conta convertendo os campos', async () => {
    const fetchFn = jest.fn().mockResolvedValue(
      jsonResponse({ response: { games: [{ appid: 620, name: 'Portal 2', playtime_forever: 90, rtime_last_played: 1765700000 }, { appid: 10, rtime_last_played: 0 }] } }),
    );

    const games = await new SteamService('chave', fetchFn).getOwnedGames('76561198000000000');

    expect(games).toEqual([
      { appId: 620, name: 'Portal 2', playtimeMinutes: 90, lastPlayedAt: new Date(1765700000 * 1000) },
      { appId: 10, name: 'App 10', playtimeMinutes: 0, lastPlayedAt: null },
    ]);
    const url = new URL(fetchFn.mock.calls[0][0]);
    expect(url.pathname).toBe('/IPlayerService/GetOwnedGames/v1/');
    expect(url.searchParams.get('key')).toBe('chave');
    expect(url.searchParams.get('steamid')).toBe('76561198000000000');
    expect(url.searchParams.get('include_appinfo')).toBe('true');
  });

  it('devolve lista vazia quando o perfil é privado', async () => {
    const fetchFn = jest.fn().mockResolvedValue(jsonResponse({ response: {} }));
    expect(await new SteamService('chave', fetchFn).getOwnedGames('1')).toEqual([]);
  });

  it('resolve o nome personalizado em SteamID64', async () => {
    const fetchFn = jest.fn().mockResolvedValue(jsonResponse({ response: { success: 1, steamid: '765' } }));
    expect(await new SteamService('chave', fetchFn).resolveVanityUrl('meu_perfil')).toBe('765');
  });

  it('devolve null quando o nome personalizado não existe', async () => {
    const fetchFn = jest.fn().mockResolvedValue(jsonResponse({ response: { success: 42 } }));
    expect(await new SteamService('chave', fetchFn).resolveVanityUrl('nao-existe')).toBeNull();
  });

  it('lança SteamError quando a Steam responde com erro', async () => {
    const fetchFn = jest.fn().mockResolvedValue(jsonResponse({}, 403));
    await expect(new SteamService('chave', fetchFn).getOwnedGames('1')).rejects.toThrow(SteamError);
  });

  it('não vaza a chave da API na mensagem quando a conexão falha', async () => {
    const fetchFn = jest.fn().mockRejectedValue(new Error('falha em https://api.steampowered.com/?key=segredo'));
    const error = await new SteamService('segredo', fetchFn).getOwnedGames('1').catch((e) => e);
    expect(error).toBeInstanceOf(SteamError);
    expect(error.message).not.toContain('segredo');
  });
});
