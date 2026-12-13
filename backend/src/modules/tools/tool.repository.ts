import { active, repository, search } from '../../shared/database';
import { CuttingMode } from '../cutting-parameters/cutting.model';
import { Tool } from './tool.model';
import type { ToolQuery } from './tool.validation';
export const tools = repository(Tool);
async function filter(query: ToolQuery) {
  const { q, machine, group, brand, diameter, iso } = query;
  const modes = iso ? await CuttingMode.distinct('tool', { iso, ...active }) : [];
  return {
    ...active,
    ...search(['code', 'name', 'brand', 'group', 'usage'], q),
    ...(machine && { machine }),
    ...(group && { group }),
    ...(brand && { brand }),
    ...(diameter && { diameter }),
    ...(iso && { $and: [{ $or: [{ isoGroups: iso }, { _id: { $in: modes } }] }] }),
  };
}
export const toolPage = async (query: ToolQuery) =>
  tools.list(await filter(query), query, [
    'code',
    'name',
    'brand',
    'machine',
    'group',
    'diameter',
    'location',
    'unitPrice',
    'status',
  ]);
export const toolExport = async (query: ToolQuery) =>
  Tool.find(await filter(query))
    .sort({ code: 1 })
    .limit(10000)
    .lean();
