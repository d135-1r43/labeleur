import { ENTITIES, type EntityId } from '../db/entities';

export interface RecordLink {
  origin: string;
  entity: EntityId;
  id: string;
}

/** Reads a record link, `https://labeleur.example/r/{entity}/{id}`. */
export function parseLink(link: string): RecordLink {
  const url = new URL(link);
  // The API key goes along with every request, so it must not travel in the clear.
  if (url.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(url.hostname)) throw new Error('Nur https-Adressen (oder localhost) sind erlaubt.');
  const path = url.pathname.match(/^\/r\/([a-z]+)\/([^/]+)\/?$/);
  const entity = path && ENTITIES.find((e) => e.id === path[1]);
  if (!entity) throw new Error('Das ist kein Labeleur-Link. Erwartet: https://…/r/<sammlung>/<id>');
  return { origin: url.origin, entity: entity.id, id: decodeURIComponent(path[2]) };
}
