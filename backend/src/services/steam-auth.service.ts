import { AppError } from '../errors/app-error';
import { SteamError } from './steam.service';

export const STEAM_OPENID_URL = 'https://steamcommunity.com/openid/login';

const OPENID_NS = 'http://specs.openid.net/auth/2.0';
const IDENTIFIER_SELECT = `${OPENID_NS}/identifier_select`;
const CLAIMED_ID = /^https:\/\/steamcommunity\.com\/openid\/id\/(\d{17})$/;

export class SteamAuthError extends AppError {
  constructor(message: string) {
    super(401, message);
  }
}

/**
 * Login com a Steam via OpenID 2.0. O jogador autentica no site da Steam e
 * volta para `callbackUrl`; a resposta só é aceita depois que a própria
 * Steam confirma a assinatura (check_authentication).
 */
export class SteamAuthService {
  constructor(
    /** Endereço (alcançável pelo navegador) que recebe o retorno da Steam. */
    private readonly callbackUrl: string,
    /** Origem do app, mostrada ao jogador na tela de login da Steam. */
    private readonly realm: string,
    private readonly fetchFn: typeof fetch = (input, init) => fetch(input, init),
  ) {}

  buildLoginUrl(): string {
    const params = new URLSearchParams({
      'openid.ns': OPENID_NS,
      'openid.mode': 'checkid_setup',
      'openid.return_to': this.callbackUrl,
      'openid.realm': this.realm,
      'openid.identity': IDENTIFIER_SELECT,
      'openid.claimed_id': IDENTIFIER_SELECT,
    });
    return `${STEAM_OPENID_URL}?${params}`;
  }

  /** Valida o retorno da Steam e devolve o SteamID64 de quem entrou. */
  async verify(query: Record<string, unknown>): Promise<string> {
    const params: Record<string, string> = {};
    for (const [key, value] of Object.entries(query)) {
      if (!key.startsWith('openid.')) continue;
      if (typeof value !== 'string') throw new SteamAuthError('Resposta de login da Steam inválida.');
      params[key] = value;
    }

    if (params['openid.mode'] === 'cancel') throw new SteamAuthError('Login com a Steam cancelado.');
    if (params['openid.mode'] !== 'id_res' || params['openid.op_endpoint'] !== STEAM_OPENID_URL) {
      throw new SteamAuthError('Resposta de login da Steam inválida.');
    }
    if (!this.isOwnCallback(params['openid.return_to'])) {
      throw new SteamAuthError('Resposta de login da Steam não é para este aplicativo.');
    }

    await this.confirmWithSteam(params);

    const steamId = CLAIMED_ID.exec(params['openid.claimed_id'] ?? '')?.[1];
    if (!steamId) throw new SteamAuthError('Resposta de login da Steam inválida.');
    return steamId;
  }

  private isOwnCallback(returnTo: string | undefined): boolean {
    try {
      const actual = new URL(returnTo ?? '');
      const expected = new URL(this.callbackUrl);
      return actual.origin === expected.origin && actual.pathname === expected.pathname;
    } catch {
      return false;
    }
  }

  private async confirmWithSteam(params: Record<string, string>): Promise<void> {
    let response: Response;
    try {
      response = await this.fetchFn(STEAM_OPENID_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ ...params, 'openid.mode': 'check_authentication' }),
      });
    } catch {
      throw new SteamError('Não foi possível conectar à Steam.');
    }
    if (!response.ok) throw new SteamError(`A Steam respondeu com status ${response.status}.`);

    const body = await response.text();
    if (!/^is_valid:true$/m.test(body)) throw new SteamAuthError('A Steam não confirmou o login.');
  }
}
