import type { Brand } from '../api/types';
import type { DbRecord } from '../db/types';

/** Who a record prints as: its own brand, or the default. Undefined only before the brands are loaded. */
export const brandOf = (brands: Brand[], rec?: DbRecord): Brand | undefined => brands.find((b) => b.id === rec?.brandId) ?? brands.find((b) => b.default) ?? brands[0];
