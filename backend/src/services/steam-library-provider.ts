/** Jogo da conta Steam, como a Steam informa. */
export interface SteamOwnedGame {
  appId: number;
  name: string;
  /** Tempo jogado, em minutos. */
  playtimeMinutes: number;
  /** Última vez que abriu o jogo; `null` se nunca abriu (ou a Steam não sabe). */
  lastPlayedAt: Date | null;
}

/** Fonte da biblioteca de um jogador na Steam. */
export interface SteamLibraryProvider {
  /** Converte o nome da URL personalizada do perfil em SteamID64. `null` se não existir. */
  resolveVanityUrl(vanityName: string): Promise<string | null>;
  /** Jogos da conta. Lista vazia quando o perfil é privado ou não tem jogos. */
  getOwnedGames(steamId: string): Promise<SteamOwnedGame[]>;
}
