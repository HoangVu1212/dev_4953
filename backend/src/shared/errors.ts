export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details: unknown[] = [],
  ) {
    super(message);
  }
}
export const missing = (entity = 'Dữ liệu') => new HttpError(404, 'NOT_FOUND', entity + ' không tồn tại');
export const conflict = (message: string) => new HttpError(409, 'CONFLICT', message);
export const invalid = (message: string) => new HttpError(422, 'INVALID_INPUT', message);
export const forbidden = () => new HttpError(403, 'FORBIDDEN', 'Bạn không có quyền thực hiện thao tác này');
export const unauthorized = () =>
  new HttpError(401, 'UNAUTHORIZED', 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn');
