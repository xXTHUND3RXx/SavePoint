import { ValidationError } from '../../src/errors/app-error';
import { parseSteamImportInput } from '../../src/validators/steam-import.validator';

describe('parseSteamImportInput', () => {
  it('aceita um SteamID64', () => {
    expect(parseSteamImportInput({ steamId: ' 76561198000000000 ' })).toEqual({ kind: 'id', value: '76561198000000000' });
  });

  it('aceita o nome personalizado do perfil', () => {
    expect(parseSteamImportInput({ steamId: 'meu_perfil' })).toEqual({ kind: 'vanity', value: 'meu_perfil' });
  });

  it('extrai o identificador do link do perfil', () => {
    expect(parseSteamImportInput({ steamId: 'https://steamcommunity.com/id/meu_perfil/' })).toEqual({
      kind: 'vanity',
      value: 'meu_perfil',
    });
    expect(parseSteamImportInput({ steamId: 'steamcommunity.com/profiles/76561198000000000' })).toEqual({
      kind: 'id',
      value: '76561198000000000',
    });
  });

  it.each([undefined, null, '', '   ', 123, 'a', 'nome com espaço', 'x'.repeat(40)])(
    'rejeita steamId inválido (%p)',
    (steamId) => {
      expect(() => parseSteamImportInput({ steamId })).toThrow(ValidationError);
    },
  );

  it('rejeita corpo que não é objeto', () => {
    expect(() => parseSteamImportInput(undefined)).toThrow(ValidationError);
  });
});
