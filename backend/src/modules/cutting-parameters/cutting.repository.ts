import { active, repository, search } from '../../shared/database';
import { CuttingMode } from './cutting.model';
import type { ModeQuery } from './cutting.validation';

export const cuttingModes = repository(CuttingMode);

export function listModes(query: ModeQuery, toolId = query.toolId) {
  return cuttingModes.list(
    {
      ...active,
      ...search(['strategy', 'source', 'note'], query.q),
      ...(toolId && { tool: toolId }),
      ...(query.iso && { iso: query.iso }),
    },
    query,
    ['iso', 'strategy', 'createdAt'],
  );
}
