import { active, atomic } from '../../shared/database';
import { missing } from '../../shared/errors';
import { signal } from '../notifications/notifications';
import type { ToolRecord } from '../tools/tool.model';
import { tools } from '../tools/tool.repository';
import { calculate } from './cutting.calculator';
import { cuttingModes, listModes } from './cutting.repository';
import type { ModeData, ModeQuery } from './cutting.validation';

export { listModes };

export async function listToolModes(toolId: string, query: ModeQuery) {
  await tools.get(toolId, active);
  return listModes(query, toolId);
}

function validateMode(tool: ToolRecord, mode: ModeData) {
  calculate({
    machine: tool.machine,
    diameter: tool.diameter,
    flutes: tool.flutes,
    speedMode: mode.speedMode,
    speed: mode.speed,
    feedMode: mode.feedMode,
    feed: mode.feed,
    ap: mode.ap,
    ae: mode.ae,
  });
}

export async function createMode(toolId: string, data: ModeData) {
  const result = await atomic(async (session) => {
    validateMode(await tools.get(toolId, active, session), data);
    return cuttingModes.create({ ...data, tool: toolId }, session);
  });
  signal('tool:updated');
  return result;
}

export async function updateMode(id: string, data: Partial<ModeData>) {
  const result = await atomic(async (session) => {
    const before = await cuttingModes.get(id, active, session);
    const tool = await tools.get(String(before.tool), active, session);
    validateMode(tool, { ...before, ...data });
    const row = await cuttingModes.update({ _id: id, ...active }, data, session);
    if (!row) throw missing();
    return row;
  });
  signal('tool:updated');
  return result;
}

export async function archiveMode(id: string) {
  const row = await cuttingModes.update({ _id: id, ...active }, { deletedAt: new Date() });
  if (!row) throw missing();
  signal('tool:updated');
}
