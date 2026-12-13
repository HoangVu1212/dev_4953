import { basename } from 'node:path';
import multer from 'multer';
import { env } from '../config/env';
import { collection, repository, ref, type Entity } from './database';
import { HttpError, missing } from './errors';
import type { Request, Response } from 'express';
interface FileRecord extends Entity {
  owner: string;
  area: string;
  fileName: string;
  mime: string;
  content: Buffer;
}
export const FileStore = collection<FileRecord>(
  'Attachment',
  'attachments',
  {
    owner: ref('User'),
    area: String,
    fileName: String,
    mime: String,
    content: { type: Buffer, select: false },
    linkedAt: Date,
  },
  [[{ owner: 1, area: 1 }], [{ linkedAt: 1 }]],
);
const repo = repository(FileStore);
export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_FILE_SIZE, files: 1, fields: 0 },
}).single('file');
export function verifyImage(file: Express.Multer.File, pdf = false) {
  const bytes = file.buffer;
  const kind = bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    ? 'image/png'
    : bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]))
      ? 'image/jpeg'
      : bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP'
        ? 'image/webp'
        : pdf && bytes.toString('ascii', 0, 5) === '%PDF-'
          ? 'application/pdf'
          : undefined;
  if (!kind || file.mimetype !== kind)
    throw new HttpError(422, 'INVALID_FILE', 'Chỉ nhận PNG, JPG, WebP hoặc PDF theo biểu mẫu');
  return kind;
}
export async function saveAttachment(req: Request, area: 'drawings' | 'tools') {
  if (!req.file) throw new HttpError(400, 'FILE_REQUIRED', 'Chọn tệp cần tải');
  const mime = verifyImage(req.file, area === 'drawings');
  const file = await repo.create({
    owner: req.identity!.id,
    area,
    mime,
    fileName: basename(req.file.originalname).slice(0, 180),
    content: req.file.buffer,
  });
  return { _id: file._id, fileName: file.fileName, mime: file.mime };
}
export async function serveAttachment(res: Response, id: string, area: string) {
  const file = await FileStore.findOne({ _id: id, area }).select('+content');
  if (!file) throw missing('Tệp');
  res.type(file.mime).set('Cache-Control', 'private, no-store');
  if (file.mime === 'application/pdf') res.attachment(file.fileName).type(file.mime);
  res.send(file.content);
}
