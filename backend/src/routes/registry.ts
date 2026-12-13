import { Router, type Request, type Response, type RequestHandler } from 'express';
import type { ZodTypeAny } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';
import type { Permission, Role } from '../constants/permissions';
import {
  authenticate,
  authorize,
  cookieOrigin,
  requirePasswordChange,
  requirePermission,
} from '../middlewares/auth';
export const api = Router();
type Method = 'get' | 'post' | 'patch' | 'delete';
type Options = {
  public?: boolean;
  permission?: Permission;
  roles?: Role[];
  cookie?: boolean;
  allowTemporary?: boolean;
  body?: ZodTypeAny;
  query?: ZodTypeAny;
  middleware?: RequestHandler[];
  status?: number;
  upload?: boolean;
  download?: string;
};
type SchemaDocument = { properties?: Record<string, unknown>; required?: string[] };
const convertSchema = zodToJsonSchema as unknown as (
  schema: ZodTypeAny,
  options: { target: 'openApi3'; $refStrategy: 'none' },
) => SchemaDocument;
const describeSchema = (schema: ZodTypeAny) =>
  convertSchema(schema, { target: 'openApi3', $refStrategy: 'none' });
const operations: Record<string, Record<string, unknown>> = {};
export function endpoint(
  method: Method,
  path: string,
  tag: string,
  summary: string,
  opts: Options,
  handler: (req: Request, res: Response) => unknown,
) {
  const chain: RequestHandler[] = [];
  if (opts.cookie) chain.push(cookieOrigin);
  if (!opts.public) {
    chain.push(authenticate);
    if (!opts.allowTemporary) chain.push(requirePasswordChange);
    if (opts.permission) chain.push(requirePermission(opts.permission));
    if (opts.roles) chain.push(authorize(...opts.roles));
  }
  chain.push(...(opts.middleware ?? []));
  api[method](path, ...chain, async (req, res) => {
    if (opts.body) req.body = opts.body.parse(req.body);
    if (opts.query) opts.query.parse(req.query);
    await handler(req, res);
  });
  const openPath = path.replace(/:(\w+)/g, '{$1}');
  const params: unknown[] = [...path.matchAll(/:(\w+)/g)].map((m) => ({
    name: m[1],
    in: 'path',
    required: true,
    schema: { type: 'string', pattern: '^[a-fA-F0-9]{24}$' },
  }));
  if (opts.query) {
    const query = describeSchema(opts.query);
    Object.entries(query.properties ?? {}).forEach(([name, schema]) =>
      params.push({ name, in: 'query', required: query.required?.includes(name) ?? false, schema }),
    );
  }
  (operations[openPath] ??= {})[method] = {
    tags: [tag],
    summary,
    parameters: params,
    security: opts.public
      ? opts.cookie && path !== '/auth/login'
        ? [{ refreshCookie: [] }]
        : []
      : [{ bearerAuth: [] }],
    ...(opts.permission && { 'x-permission': opts.permission }),
    ...(opts.body && {
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: describeSchema(opts.body),
          },
        },
      },
    }),
    ...(opts.upload && {
      requestBody: {
        required: true,
        content: {
          'multipart/form-data': {
            schema: {
              type: 'object',
              required: ['file'],
              properties: { file: { type: 'string', format: 'binary' } },
            },
          },
        },
      },
    }),
    responses: {
      [opts.status ?? 200]: {
        description: 'Thao tác thành công',
        content: opts.download
          ? { [opts.download]: { schema: { type: 'string', format: 'binary' } } }
          : { 'application/json': { schema: { $ref: '#/components/schemas/Success' } } },
      },
      ...Object.fromEntries(
        [400, 401, 403, 404, 409, 422, 429, 500].map((code) => [
          code,
          {
            description: 'Lỗi yêu cầu',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
          },
        ]),
      ),
    },
  };
}
export const openapi = () => ({
  openapi: '3.0.3',
  info: { title: 'Nakano Precision CNC API', version: '1.0.0' },
  servers: [{ url: '/api/v1' }],
  paths: operations,
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      refreshCookie: { type: 'apiKey', in: 'cookie', name: 'nakano_refresh' },
    },
    schemas: {
      Success: {
        type: 'object',
        required: ['success', 'message', 'data', 'meta'],
        properties: {
          success: { type: 'boolean', enum: [true] },
          message: { type: 'string' },
          data: {},
          meta: { type: 'object' },
        },
      },
      Error: {
        type: 'object',
        required: ['success', 'message', 'errorCode', 'errors'],
        properties: {
          success: { type: 'boolean', enum: [false] },
          message: { type: 'string' },
          errorCode: { type: 'string' },
          errors: { type: 'array', items: {} },
        },
      },
    },
  },
});
