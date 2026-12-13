import { createServer } from 'node:http';
import mongoose from 'mongoose';
import { createApp } from './app';
import { connectDatabase } from './config/database';
import { env } from './config/env';
import { attachSockets } from './sockets';

function startupError(error: unknown) {
  if (!(error instanceof Error)) return 'Lỗi không xác định';
  const code =
    'code' in error && (typeof error.code === 'string' || typeof error.code === 'number')
      ? ` (${error.code})`
      : '';
  if ('syscall' in error && (error.syscall === 'querySrv' || error.syscall === 'queryTxt')) {
    return `Không phân giải được DNS của MongoDB Atlas${code}. Kiểm tra kết nối mạng và máy chủ DNS.`;
  }
  if (error.name === 'MongoServerSelectionError') {
    return `Không kết nối được MongoDB${code}. Kiểm tra kết nối mạng và Network Access trên Atlas.`;
  }
  const message = error.message.replace(/mongodb(?:\+srv)?:\/\/[^\s]+/gi, '[URI MongoDB]');
  return `${error.name}${code}${message ? ' · ' + message : ''}`;
}

async function main() {
  let phase = 'kết nối MongoDB';
  try {
    await connectDatabase();
    phase = 'khởi tạo máy chủ HTTP';
    const server = createServer(createApp());
    const io = attachSockets(server);
    server.on('error', (error: NodeJS.ErrnoException) => {
      const detail =
        error.code === 'EADDRINUSE'
          ? `Cổng ${env.PORT} đang được sử dụng (EADDRINUSE).`
          : startupError(error);
      console.error('Không thể mở API.', detail);
      void io.close().finally(() => mongoose.disconnect());
      process.exitCode = 1;
    });
    server.listen(env.PORT, () => console.log('Nakano CNC API: http://localhost:' + env.PORT));
    const stop = () => {
      void io.close().finally(() => mongoose.disconnect());
    };
    process.once('SIGTERM', stop);
    process.once('SIGINT', stop);
  } catch (error) {
    console.error(`Không thể khởi động API ở bước ${phase}.`, startupError(error));
    await mongoose.disconnect();
    process.exitCode = 1;
  }
}
void main();
