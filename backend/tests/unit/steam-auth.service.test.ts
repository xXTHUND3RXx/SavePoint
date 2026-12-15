import { SteamError } from '../../src/services/steam.service';
import { STEAM_OPENID_URL, SteamAuthError, SteamAuthService } from '../../src/services/steam-auth.service';

const CALLBACK = 'http://localhost:5173/api/auth/steam/callback';
const REALM = 'http://localhost:5173';
const STEAM_ID = '76561198000000000';

function validQuery(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    'openid.ns': 'http://specs.openid.net/auth/2.0',
    'openid.mode': 'id_res',
    'openid.op_endpoint': STEAM_OPENID_URL,
    'openid.claimed_id': `https://steamcommunity.com/openid/id/${STEAM_ID}`,
    'openid.identity': `https://steamcommunity.com/openid/id/${STEAM_ID}`,
    'openid.return_to': CALLBACK,
    'openid.response_nonce': '2026-12-14T00:00:00Zabc',
    'openid.assoc_handle': '1234',
    'openid.signed': 'signed,op_endpoint,claimed_id,identity,return_to,response_nonce,assoc_handle',
    'openid.sig': 'assinatura',
    ...overrides,
  };
}

function steamAnswers(body: string, status = 200) {
  return jest.fn().mockResolvedValue(new Response(body, { status }));
}

describe('SteamAuthService', () => {
  describe('buildLoginUrl', () => {
    it('monta a URL de login da Steam com retorno e realm', () => {
      const url = new URL(new SteamAuthService(CALLBACK, REALM).buildLoginUrl());

      expect(url.origin + url.pathname).toBe(STEAM_OPENID_URL);
      expect(url.searchParams.get('openid.mode')).toBe('checkid_setup');
      expect(url.searchParams.get('openid.return_to')).toBe(CALLBACK);
      expect(url.searchParams.get('openid.realm')).toBe(REALM);
      expect(url.searchParams.get('openid.identity')).toContain('identifier_select');
    });
  });

  describe('verify', () => {
    it('devolve o SteamID depois que a Steam confirma a assinatura', async () => {
      const fetchFn = steamAnswers('ns:http://specs.openid.net/auth/2.0\nis_valid:true\n');

      expect(await new SteamAuthService(CALLBACK, REALM, fetchFn).verify(validQuery())).toBe(STEAM_ID);

      const [url, init] = fetchFn.mock.calls[0];
      expect(url).toBe(STEAM_OPENID_URL);
      const sent = new URLSearchParams(init.body);
      expect(sent.get('openid.mode')).toBe('check_authentication');
      expect(sent.get('openid.sig')).toBe('assinatura');
    });

    it('rejeita quando a Steam diz que a assinatura é inválida', async () => {
      const service = new SteamAuthService(CALLBACK, REALM, steamAnswers('is_valid:false\n'));
      await expect(service.verify(validQuery())).rejects.toThrow(SteamAuthError);
    });

    it('rejeita login cancelado sem consultar a Steam', async () => {
      const fetchFn = steamAnswers('is_valid:true');
      const service = new SteamAuthService(CALLBACK, REALM, fetchFn);

      await expect(service.verify({ 'openid.mode': 'cancel' })).rejects.toThrow('cancelado');
      expect(fetchFn).not.toHaveBeenCalled();
    });

    it('rejeita resposta emitida para outro site (return_to diferente)', async () => {
      const fetchFn = steamAnswers('is_valid:true');
      const query = validQuery({ 'openid.return_to': 'http://outro-site.com/api/auth/steam/callback' });

      await expect(new SteamAuthService(CALLBACK, REALM, fetchFn).verify(query)).rejects.toThrow(SteamAuthError);
      expect(fetchFn).not.toHaveBeenCalled();
    });

    it('rejeita endpoint que não é o da Steam', async () => {
      const query = validQuery({ 'openid.op_endpoint': 'https://falso.example/openid/login' });
      await expect(new SteamAuthService(CALLBACK, REALM, steamAnswers('is_valid:true')).verify(query)).rejects.toThrow(
        SteamAuthError,
      );
    });

    it('rejeita claimed_id que não é uma conta Steam', async () => {
      const query = validQuery({ 'openid.claimed_id': 'https://falso.example/openid/id/76561198000000000' });
      await expect(new SteamAuthService(CALLBACK, REALM, steamAnswers('is_valid:true')).verify(query)).rejects.toThrow(
        SteamAuthError,
      );
    });

    it('rejeita parâmetros repetidos (valores que não são texto)', async () => {
      const query = validQuery({ 'openid.sig': ['a', 'b'] });
      await expect(new SteamAuthService(CALLBACK, REALM, steamAnswers('is_valid:true')).verify(query)).rejects.toThrow(
        SteamAuthError,
      );
    });

    it('lança SteamError quando a Steam está fora do ar', async () => {
      const unreachable = jest.fn().mockRejectedValue(new Error('rede'));
      await expect(new SteamAuthService(CALLBACK, REALM, unreachable).verify(validQuery())).rejects.toThrow(SteamError);
      await expect(
        new SteamAuthService(CALLBACK, REALM, steamAnswers('', 503)).verify(validQuery()),
      ).rejects.toThrow(SteamError);
    });
  });
});
