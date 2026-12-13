import mongoose, {
  Schema,
  model,
  type FilterQuery,
  type Model,
  type ClientSession,
  type SchemaDefinition,
} from 'mongoose';
import type { z } from 'zod';
import type { pagination } from './validation';
import { missing } from './errors';
export type Entity = {
  _id: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date | null;
};
export type Row = Record<string, unknown>;
export type Page = z.infer<typeof pagination>;
export const active = { deletedAt: null };
export const softDelete = { deletedAt: { type: Date, default: null, index: true } };
export const ref = (name: string, required = true) => ({ type: Schema.Types.ObjectId, ref: name, required });
export function collection<T extends Entity>(
  name: string,
  plural: string,
  fields: SchemaDefinition,
  indexes: Array<[Record<string, 1 | -1>, Record<string, unknown>?]> = [],
) {
  const schema = new Schema<T>(fields as SchemaDefinition<T>, {
    collection: plural,
    timestamps: true,
    strict: 'throw',
    versionKey: false,
  });
  for (const [keys, options] of indexes) schema.index(keys, options);
  return model<T>(name, schema);
}
export const atomic = <T>(work: (session: ClientSession) => Promise<T>) =>
  mongoose.connection.transaction(work);
export const escapeRegex = (v: string) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const search = (fields: string[], q?: string) =>
  q ? { $or: fields.map((f) => ({ [f]: new RegExp(escapeRegex(q), 'i') })) } : {};
export function repository<T extends Entity>(model: Model<T>) {
  return {
    model,
    async get(id: string, filter: FilterQuery<T> = {}, session?: ClientSession) {
      const row = await model
        .findOne({ ...filter, _id: id } as FilterQuery<T>)
        .session(session ?? null)
        .lean();
      if (!row) throw missing();
      return row as unknown as T;
    },
    async list(filter: FilterQuery<T>, query: Page, sorts: string[] = []) {
      const key = query.sort && sorts.includes(query.sort) ? query.sort : 'createdAt';
      const order = query.order === 'asc' ? 1 : -1;
      const [data, total] = await Promise.all([
        model
          .find(filter)
          .sort({ [key]: order, _id: order })
          .skip((query.page - 1) * query.limit)
          .limit(query.limit)
          .lean(),
        model.countDocuments(filter),
      ]);
      return { data, meta: { total, page: query.page, limit: query.limit } };
    },
    async create(values: object, session?: ClientSession) {
      const [row] = await model.create([values], { session });
      return row.toObject() as T;
    },
    async update(filter: FilterQuery<T>, values: object, session?: ClientSession) {
      return (await model
        .findOneAndUpdate(filter, { $set: values }, { session, new: true, runValidators: true })
        .lean()) as unknown as T | null;
    },
  };
}
