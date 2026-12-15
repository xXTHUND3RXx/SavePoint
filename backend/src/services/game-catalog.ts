/** Dados de um jogo no catálogo externo (IGDB). */
export interface CatalogEntry {
  /** Id do jogo na IGDB. */
  externalId: number;
  genre: string;
  /** `null` quando o catálogo não tem capa. */
  coverUrl: string | null;
}

/** Catálogo capaz de relacionar jogos da Steam com jogos da IGDB. */
export interface GameCatalog {
  /** Devolve, por appid da Steam, os jogos que o catálogo reconhece. */
  findBySteamAppIds(appIds: number[]): Promise<Map<number, CatalogEntry>>;
}
