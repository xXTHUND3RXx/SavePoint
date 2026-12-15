import { ValidationError } from '../errors/app-error';

/** Perfil Steam informado: SteamID64 ou nome da URL personalizada. */
export interface SteamProfileRef {
  kind: 'id' | 'vanity';
  value: string;
}

const STEAM_ID64 = /^\d{17}$/;
const VANITY = /^[A-Za-z0-9_-]{2,32}$/;
const PROFILE_URL = /^(?:https?:\/\/)?steamcommunity\.com\/(profiles|id)\/([^/?#]+)/i;

/** Aceita SteamID64, nome personalizado ou o link completo do perfil. */
export function parseSteamImportInput(rawBody: unknown): SteamProfileRef {
  const raw =
    typeof rawBody === 'object' && rawBody !== null ? (rawBody as Record<string, unknown>).steamId : undefined;

  if (typeof raw !== 'string' || raw.trim() === '') {
    throw new ValidationError(['"steamId" é obrigatório (SteamID64, nome do perfil ou link do perfil).']);
  }

  let value = raw.trim();
  const url = PROFILE_URL.exec(value);
  if (url) value = url[2];

  if (STEAM_ID64.test(value)) return { kind: 'id', value };
  if (VANITY.test(value)) return { kind: 'vanity', value };

  throw new ValidationError(['"steamId" deve ser um SteamID64 (17 dígitos), o nome do perfil ou o link do perfil.']);
}
