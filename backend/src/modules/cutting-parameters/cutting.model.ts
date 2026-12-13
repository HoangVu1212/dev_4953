import { collection, ref, softDelete, type Entity } from '../../shared/database';
import type { ModeData } from './cutting.validation';

interface Mode extends Entity, ModeData {
  tool: string;
}
export const CuttingMode = collection<Mode>(
  'CuttingMode',
  'cutting_parameters',
  {
    tool: ref('Tool'),
    iso: String,
    strategy: String,
    speedMode: String,
    speed: Number,
    feedMode: String,
    feed: Number,
    ap: Number,
    ae: Number,
    note: String,
    source: String,
    ...softDelete,
  },
  [
    [
      { tool: 1, iso: 1, strategy: 1 },
      { unique: true, partialFilterExpression: { deletedAt: null } },
    ],
  ],
);
