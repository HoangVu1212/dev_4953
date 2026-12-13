import { EventEmitter } from 'node:events';
export const events = new EventEmitter();
export const userRoom = (id: string) => 'user:' + id;
