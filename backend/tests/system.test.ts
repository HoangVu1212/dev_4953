import { existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import ExcelJS from 'exceljs';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import request from 'supertest';
import { renderMail } from '../src/config/mail-template';

const origin = 'http://localhost:5173';
const initial = 'Test-Local-CNC!45';
const email = 'admin@nakano.test';
const auth = (token: string) => ({ Authorization: 'Bearer ' + token });
const api = '/api/v1';
const catalogTool = {
  code: 'EM-10',
  name: 'Dao phay ngón D10',
  machine: 'PHAY',
  group: 'EM',
  diameter: 10,
  flutes: 4,
  minStock: 1,
  unitPrice: 10000,
};
const drawingInput = {
  code: 'CNC-01',
  managementCode: 'TST-1',
  name: 'Chi tiết thử nghiệm',
  material: 'S45C',
  difficulty: 'D2',
};
type Session = { token: string; cookie: string; id: string };
let repl: MongoMemoryReplSet;
let app: ReturnType<typeof import('../src/app').createApp>;
let seedAdmin: typeof import('../src/seeds/admin.seed').seedAdmin;
let admin: Session, engineer: Session, crib: Session, operator: Session;
let drawing: string, version: string, stage: string, tool: string, sheet: string;
let seedWasCreated: boolean;

beforeAll(async () => {
  try {
    const local = path.join(
      process.env.ProgramFiles ?? 'C:/Program Files',
      'MongoDB',
      'Server',
      '8.0',
      'bin',
      'mongod.exe',
    );
    const systemBinary = process.env.MONGOMS_SYSTEM_BINARY ?? (existsSync(local) ? local : undefined);
    repl = await MongoMemoryReplSet.create({
      replSet: { count: 1, storageEngine: 'wiredTiger' },
      binary: systemBinary ? { systemBinary } : undefined,
    });
    Object.assign(process.env, {
      NODE_ENV: 'test',
      CLIENT_URL: origin,
      MONGODB_URI: repl.getUri(),
      MONGODB_DB: 'nakano_test_' + randomUUID().replace(/-/g, ''),
      JWT_ACCESS_SECRET: 'test-access-independent-key-123456789',
      JWT_REFRESH_SECRET: 'test-refresh-independent-key-123456789',
    });
    const { createApp } = await import('../src/app');
    const { connectDatabase } = await import('../src/config/database');
    ({ seedAdmin } = await import('../src/seeds/admin.seed'));
    await connectDatabase();
    app = createApp();
    seedWasCreated = await seedAdmin(email, 'Admin test', initial);
  } catch (error) {
    throw new Error('Local test setup failed: ' + String(error), { cause: error });
  }
});
afterAll(async () => {
  await mongoose.disconnect();
  await repl?.stop();
});
async function login(address: string, password = initial): Promise<Session> {
  const response = await request(app)
    .post(api + '/auth/login')
    .set('Origin', origin)
    .send({ email: address, password })
    .expect(200);
  return {
    token: response.body.data.accessToken,
    cookie: (response.headers['set-cookie'] as unknown as string[])[0].split(';')[0],
    id: response.body.data.user._id,
  };
}
async function issue(role: 'ENGINEER' | 'TOOL_CRIB' | 'OPERATOR') {
  const userMail = role.toLowerCase() + '@nakano.test';
  const response = await request(app)
    .post(api + '/users')
    .set(auth(admin.token))
    .send({
      mode: 'temporary',
      temporaryPassword: initial,
      role,
      name: 'Nhân viên ' + role,
      email: userMail,
      employeeCode: role,
    })
    .expect(201);
  expect(response.body.data).toMatchObject({ role, mustChangePassword: true, emailDelivery: 'UNCONFIGURED' });
  expect(response.body.data.passwordHash).toBeUndefined();
  const first = await login(userMail);
  await request(app)
    .get(api + '/tools')
    .set(auth(first.token))
    .expect(403);
  const changed = 'Changed-Loc@l-48!';
  await request(app)
    .post(api + '/auth/change-password')
    .set(auth(first.token))
    .send({ currentPassword: initial, password: changed })
    .expect(200);
  await request(app)
    .get(api + '/tools')
    .set(auth(first.token))
    .expect(401);
  return login(userMail, changed);
}
const command = () => request(app);
describe('Xác thực và quyền truy cập', () => {
  test('seed idempotent, ADMIN đăng nhập và cookie HttpOnly', async () => {
    expect(seedWasCreated).toBe(true);
    expect(await seedAdmin(email, 'Changed', 'Another-test-password!')).toBe(false);
    admin = await login(email);
    const me = await command()
      .get(api + '/auth/me')
      .set(auth(admin.token))
      .expect(200);
    expect(me.body.data).toMatchObject({ role: 'ADMIN', name: 'Admin test' });
    expect(me.body.data.passwordHash).toBeUndefined();
    const signed = await command()
      .post(api + '/auth/login')
      .set('Origin', origin)
      .send({ email, password: initial })
      .expect(200);
    expect(String(signed.headers['set-cookie'])).toMatch(/HttpOnly/);
    expect(signed.body.data.refreshToken).toBeUndefined();
  });
  test('sai mật khẩu và chặn origin ngoài', async () => {
    await command()
      .post(api + '/auth/login')
      .set('Origin', origin)
      .send({ email, password: 'incorrect' })
      .expect(401);
    await command()
      .post(api + '/auth/login')
      .set('Origin', 'https://example.test')
      .send({ email, password: initial })
      .expect(403);
  });
  test('cấp ba vai trò và bắt buộc đổi mật khẩu', async () => {
    engineer = await issue('ENGINEER');
    crib = await issue('TOOL_CRIB');
    operator = await issue('OPERATOR');
    await command()
      .get(api + '/users/summary')
      .set(auth(engineer.token))
      .expect(403);
    const summary = await command()
      .get(api + '/users/summary')
      .set(auth(admin.token))
      .expect(200);
    expect(summary.body.data).toEqual({ total: 4, byStatus: { ACTIVE: 4 } });
  });
  test('chỉ công khai thông tin đơn vị đã cấu hình và cho phép quản trị viên xóa giá trị', async () => {
    const settingsUrl = api + '/system/settings';
    const brandingUrl = api + '/system/branding';
    const headers = auth(admin.token);
    const branding = { workspaceName: 'Xưởng kiểm thử', contact: 'hotro@example.test' };
    await mongoose.connection.collection('system_settings').insertOne({
      key: 'internal-only-test',
      value: 'not-public',
    });

    expect((await command().get(brandingUrl).expect(200)).body.data).toEqual({});
    await command().get(settingsUrl).expect(401);
    await command().patch(settingsUrl).set(auth(operator.token)).send(branding).expect(403);
    await command().patch(settingsUrl).set(headers).send({ 'active-admin-guard': 'invalid' }).expect(422);
    await command()
      .patch(settingsUrl)
      .set(headers)
      .send({ workspaceName: ` ${branding.workspaceName} `, contact: branding.contact })
      .expect(200);
    expect((await command().get(brandingUrl).expect(200)).body.data).toEqual(branding);
    expect((await command().get(settingsUrl).set(headers).expect(200)).body.data).toEqual(branding);

    await command().patch(settingsUrl).set(headers).send({ contact: '' }).expect(200);
    expect((await command().get(brandingUrl).expect(200)).body.data).toEqual({
      workspaceName: branding.workspaceName,
    });
    await command().patch(settingsUrl).set(headers).send({ workspaceName: '' }).expect(200);
    expect((await command().get(brandingUrl).expect(200)).body.data).toEqual({});
  });
  test('email cấp tài khoản chứa mật khẩu tạm và nhật ký gửi không lưu nội dung thư', async () => {
    const mail = jest.requireActual<typeof import('../src/config/mail')>('../src/config/mail');
    const deliver = jest.spyOn(mail, 'deliver');
    const address = 'temporary-mail@nakano.test';
    const temporaryPassword = 'Temporary-Mail!756';
    try {
      const created = await command()
        .post(api + '/users')
        .set(auth(admin.token))
        .send({
          mode: 'temporary',
          temporaryPassword,
          role: 'OPERATOR',
          name: 'Nhân viên nhận email',
          email: address,
          employeeCode: 'TEMP-MAIL',
        })
        .expect(201);
      expect(deliver).toHaveBeenCalledWith(address, 'account', { temporaryPassword });
      const email = renderMail('account', address, origin, deliver.mock.calls[0][2]);
      expect(email.text).toContain(`Mật khẩu tạm thời\n${temporaryPassword}`);
      expect(email.html).toContain(`href="${origin}/login"`);
      expect(email.html).toContain(temporaryPassword);
      expect(created.body.data).toMatchObject({ mustChangePassword: true, emailDelivery: 'UNCONFIGURED' });
      expect(JSON.stringify(created.body)).not.toContain(temporaryPassword);

      const entry = await mongoose.connection.collection('mail_deliveries').findOne({
        recipient: address,
        template: 'account',
      });
      expect(entry).toMatchObject({ outcome: 'UNCONFIGURED', retryable: false });
      expect(entry).not.toHaveProperty('payload');
      await command()
        .post(api + '/system/mail/' + entry?._id + '/retry')
        .set(auth(admin.token))
        .expect(409);
    } finally {
      deliver.mockRestore();
    }
  });
  test.each([
    { label: 'bỏ qua ô mật khẩu', value: undefined, code: 'TEMP-AUTO' },
    { label: 'gửi giá trị trống', value: '', code: 'TEMP-EMPTY' },
  ])('tự tạo mật khẩu tạm khi $label', async ({ value, code }) => {
    const mail = jest.requireActual<typeof import('../src/config/mail')>('../src/config/mail');
    const deliver = jest.spyOn(mail, 'deliver');
    const address = code.toLowerCase() + '@nakano.test';
    try {
      const created = await command()
        .post(api + '/users')
        .set(auth(admin.token))
        .send({
          mode: 'temporary',
          role: 'OPERATOR',
          name: code,
          email: address,
          employeeCode: code,
          temporaryPassword: value,
        })
        .expect(201);
      expect(created.body.data).toMatchObject({ status: 'ACTIVE', mustChangePassword: true });
      expect(deliver).toHaveBeenCalledWith(address, 'account', { temporaryPassword: expect.any(String) });
      const credentials = deliver.mock.calls[0][2];
      const generated = typeof credentials === 'object' ? credentials.temporaryPassword : undefined;
      if (!generated) throw new Error('Thiếu mật khẩu tạm trong nội dung email');
      expect(JSON.stringify(created.body)).not.toContain(generated);
      const session = await login(address, generated);
      await command()
        .get(api + '/tools')
        .set(auth(session.token))
        .expect(403);
    } finally {
      deliver.mockRestore();
    }
  });
  test('nhân viên không cấp tài khoản, không xóa ADMIN cuối cùng, chặn email trùng', async () => {
    const body = {
      mode: 'temporary',
      temporaryPassword: initial,
      role: 'OPERATOR',
      name: 'X',
      email,
      employeeCode: 'OTHER',
    };
    await command()
      .post(api + '/users')
      .set(auth(engineer.token))
      .send(body)
      .expect(403);
    await command()
      .post(api + '/users')
      .set(auth(admin.token))
      .send(body)
      .expect(409);
    await command()
      .delete(api + '/users/' + admin.id)
      .set(auth(admin.token))
      .expect(403);
  });
  test('mời hàng loạt xử lý từng dòng và phân biệt tạo tài khoản với gửi email', async () => {
    const mail = jest.requireActual<typeof import('../src/config/mail')>('../src/config/mail');
    const delivery = jest
      .spyOn(mail, 'deliver')
      .mockImplementation(async (recipient) => (recipient === 'batch-two@nakano.test' ? 'FAILED' : 'SENT'));
    const first = {
      employeeCode: 'batch-01',
      name: 'Nhân viên 1',
      email: 'BATCH-ONE@nakano.test',
      role: 'OPERATOR',
    };
    const second = {
      employeeCode: 'BATCH-02',
      name: 'Nhân viên 2',
      email: 'batch-two@nakano.test',
      role: 'ENGINEER',
    };
    const employees = [
      first,
      { ...first, employeeCode: 'BATCH-DUP' },
      { ...second, employeeCode: 'BATCH-01' },
      { ...second, role: 'ADMIN' },
      second,
    ];
    try {
      await command()
        .post(api + '/users/invite-bulk')
        .set(auth(engineer.token))
        .send({ employees })
        .expect(403);
      const batch = await command()
        .post(api + '/users/invite-bulk')
        .set(auth(admin.token))
        .send({ employees })
        .expect(200);
      expect(batch.body.data).toMatchObject([
        { row: 1, status: 'CREATED', emailDelivery: 'SENT' },
        { row: 2, status: 'DUPLICATE' },
        { row: 3, status: 'DUPLICATE' },
        { row: 4, status: 'INVALID' },
        { row: 5, status: 'CREATED', emailDelivery: 'FAILED' },
      ]);
      expect(delivery.mock.calls).toHaveLength(2);
      expect(delivery.mock.calls.map(([address, kind]) => [address, kind])).toEqual(
        expect.arrayContaining([
          ['batch-one@nakano.test', 'activation'],
          ['batch-two@nakano.test', 'activation'],
        ]),
      );
      const lookup = await command()
        .get(api + '/users?q=BATCH-0')
        .set(auth(admin.token))
        .expect(200);
      expect(lookup.body.meta.total).toBe(2);
      expect(lookup.body.data).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ employeeCode: 'BATCH-01', status: 'PENDING_ACTIVATION' }),
          expect.objectContaining({ employeeCode: 'BATCH-02', status: 'PENDING_ACTIVATION' }),
        ]),
      );
      delivery.mockResolvedValue('SENT');
      const account = batch.body.data[4].userId;
      const retry = await command()
        .post(api + '/users/' + account + '/resend-activation')
        .set(auth(admin.token))
        .expect(200);
      expect(retry.body.data.emailDelivery).toBe('SENT');
    } finally {
      delivery.mockRestore();
    }
  });
  test('xem trước Excel đọc email có liên kết, vai trò QC và giữ số 0 đầu', async () => {
    const excel = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    const templateUrl = api + '/users/invite-bulk/template';
    const previewUrl = api + '/users/invite-bulk/preview';
    await command().get(templateUrl).set(auth(operator.token)).expect(403);
    const template = await command()
      .get(templateUrl)
      .set(auth(admin.token))
      .buffer(true)
      .parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => done(null, Buffer.concat(chunks)));
      })
      .expect('Content-Type', new RegExp(excel.replaceAll('.', '\\.')))
      .expect(200);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(template.body);
    const worksheet = workbook.worksheets[0];
    expect(worksheet.getColumn(1).numFmt).toBe('@');
    expect(worksheet.getColumn(4).numFmt).toBe('@');
    worksheet.addRow([
      'XL-001',
      { richText: [{ text: 'Tên ', font: { bold: true } }, { text: 'nhân viên' }] },
      { text: 'excel@nakano.test', hyperlink: 'mailto:excel@nakano.test' },
      '0900012345',
      'Tổ CNC',
      'QC',
    ]);
    const file = Buffer.from(await workbook.xlsx.writeBuffer());
    const preview = await command()
      .post(previewUrl)
      .set(auth(admin.token))
      .attach('file', file, { filename: 'test.xlsx', contentType: excel })
      .expect(200);
    expect(preview.body.data).toEqual([
      {
        employeeCode: 'XL-001',
        name: 'Tên nhân viên',
        email: 'excel@nakano.test',
        phone: '0900012345',
        department: 'Tổ CNC',
        role: 'TOOL_CRIB',
      },
    ]);
    const lookup = await command()
      .get(api + '/users?q=XL-001')
      .set(auth(admin.token))
      .expect(200);
    expect(lookup.body.data).toEqual([]);

    worksheet.getCell('D2').value = { formula: '900000000 + 12345', result: 900012345 };
    const formulaFile = Buffer.from(await workbook.xlsx.writeBuffer());
    const rejected = await command()
      .post(previewUrl)
      .set(auth(admin.token))
      .attach('file', formulaFile, { filename: 'formula.xlsx', contentType: excel })
      .expect(422);
    expect(rejected.body.message).toContain('Ô D2 (Số điện thoại) chứa công thức');
  });
  test('kích hoạt, quên mật khẩu, đổi vai trò và thu hồi phiên', async () => {
    const mail = jest.requireActual<typeof import('../src/config/mail')>('../src/config/mail');
    const delivery = jest.spyOn(mail, 'deliver').mockResolvedValue('SENT');
    const address = 'activation@nakano.test';
    try {
      const issued = await command()
        .post(api + '/users')
        .set(auth(admin.token))
        .send({
          mode: 'activation',
          role: 'OPERATOR',
          name: 'Nhân viên',
          email: address,
          employeeCode: 'ACTIVATION',
        })
        .expect(201);
      expect(issued.body.data.status).toBe('PENDING_ACTIVATION');
      const activationLink = delivery.mock.calls.find((c) => c[1] === 'activation')?.[2];
      if (typeof activationLink !== 'string') throw new Error('Thiếu liên kết kích hoạt');
      expect(renderMail('activation', address, origin, activationLink).html).toContain(
        `href="${activationLink}"`,
      );
      const verify = new URL(activationLink);
      const activation = new URLSearchParams(verify.hash.slice(1)).get('token');
      await command()
        .post(api + '/auth/activate')
        .send({ token: activation, password: initial })
        .expect(200);
      await command()
        .post(api + '/auth/activate')
        .send({ token: activation, password: initial })
        .expect(422);
      const previous = await login(address);
      await command()
        .patch(api + '/users/' + previous.id + '/role')
        .set(auth(admin.token))
        .send({ role: 'ENGINEER' })
        .expect(200);
      await command()
        .get(api + '/auth/me')
        .set(auth(previous.token))
        .expect(401);
      await command()
        .post(api + '/auth/forgot-password')
        .send({ email: address })
        .expect(200);
      for (let tries = 0; tries < 30 && !delivery.mock.calls.some((c) => c[1] === 'forgot'); tries++)
        await new Promise((resolve) => setTimeout(resolve, 20));
      const resetLink = delivery.mock.calls.find((c) => c[1] === 'forgot')?.[2];
      if (typeof resetLink !== 'string') throw new Error('Thiếu liên kết đặt lại mật khẩu');
      expect(renderMail('forgot', address, origin, resetLink).html).toContain(`href="${resetLink}"`);
      const reset = new URL(resetLink);
      const token = new URLSearchParams(reset.hash.slice(1)).get('token');
      const nextPassword = 'A-reset-local-test!9';
      await command()
        .post(api + '/auth/reset-password')
        .send({ token, password: nextPassword })
        .expect(200);
      const active = await login(address, nextPassword);
      await command()
        .post(api + '/users/' + active.id + '/revoke-sessions')
        .set(auth(admin.token))
        .expect(200);
      await command()
        .get(api + '/auth/me')
        .set(auth(active.token))
        .expect(401);
    } finally {
      delivery.mockRestore();
    }
  });
  test('refresh xoay vòng, phát hiện dùng lại và thu hồi phiên', async () => {
    const session = await login(email);
    const updated = await command()
      .post(api + '/auth/refresh')
      .set('Origin', origin)
      .set('Cookie', session.cookie)
      .expect(200);
    const next = (updated.headers['set-cookie'] as unknown as string[])[0].split(';')[0];
    expect(next).not.toBe(session.cookie);
    await command()
      .post(api + '/auth/refresh')
      .set('Origin', origin)
      .set('Cookie', session.cookie)
      .expect(401);
    await command()
      .post(api + '/auth/refresh')
      .set('Origin', origin)
      .set('Cookie', next)
      .expect(401);
  });
});
describe('Dao, bản vẽ và vòng đời Tool Sheet', () => {
  test('ENGINEER tạo dao, chặn trùng mã và kiểm tra công thức phay/tiện', async () => {
    const r = await command()
      .post(api + '/tools')
      .set(auth(engineer.token))
      .send(catalogTool)
      .expect(201);
    tool = r.body.data._id;
    await command()
      .post(api + '/tools')
      .set(auth(engineer.token))
      .send(catalogTool)
      .expect(409);
    const payload = {
      machine: 'PHAY',
      diameter: 10,
      flutes: 4,
      speedMode: 'VC',
      speed: 100,
      feedMode: 'FZ',
      feed: 0.05,
      ap: 2,
      ae: 3,
    };
    const r2 = await command()
      .post(api + '/cutting-parameters/calculate')
      .set(auth(operator.token))
      .send(payload)
      .expect(200);
    expect(r2.body.data).toMatchObject({ rpm: 3183, feed: 637, mrr: 3.82, fz: 0.05, fn: null });
    const turning = await command()
      .post(api + '/cutting-parameters/calculate')
      .set(auth(operator.token))
      .send({
        ...payload,
        machine: 'TIEN',
        speedMode: 'RPM',
        speed: 1000,
        feedMode: 'FN',
        feed: 0.15,
        override: 50,
      })
      .expect(200);
    expect(turning.body.data).toMatchObject({ rpm: 500, feed: 75, fn: 0.15, fz: null, mrr: null });
    await command()
      .post(api + '/cutting-parameters/calculate')
      .set(auth(operator.token))
      .send({ ...payload, diameter: 0 })
      .expect(422);
  });
  test('ENGINEER tạo bản vẽ và sắp xếp công đoạn với liên kết phiên bản', async () => {
    const record = await command()
      .post(api + '/drawings')
      .set(auth(engineer.token))
      .send(drawingInput)
      .expect(201);
    drawing = record.body.data._id;
    version = record.body.data.currentVersion;
    const r = await command()
      .post(api + '/drawing-versions/' + version + '/stages')
      .set(auth(engineer.token))
      .send({
        group: 'GIA_CONG',
        name: 'Phay CNC',
        operation: 'L1',
        machine: 'MC-01',
        program: 'O100',
        setupMinutes: 20,
        cycleMinutes: 5,
      })
      .expect(201);
    stage = r.body.data._id;
    const extra = await command()
      .post(api + '/drawing-versions/' + version + '/stages')
      .set(auth(engineer.token))
      .send({ group: 'IQC_VL', name: 'Kiểm tra', status: 'SKIPPED', setupMinutes: 100 })
      .expect(201);
    await command()
      .patch(api + '/drawing-versions/' + version + '/stages/reorder')
      .set(auth(engineer.token))
      .send({ order: [extra.body.data._id, stage] })
      .expect(200);
    const metrics = await command()
      .get(api + '/drawings/' + drawing + '/metrics')
      .set(auth(engineer.token))
      .expect(200);
    expect(metrics.body.data).toMatchObject({ opCount: 1, totalSetup: 20, totalCycle: 5 });
  });
  test('phiếu nháp đồng bộ công đoạn và không lộ với người vận hành', async () => {
    const r = await command()
      .post(api + '/stages/' + stage + '/tool-sheet')
      .set(auth(engineer.token))
      .send({ rows: [{ toolId: tool, t: 1 }], batchQty: 10 })
      .expect(201);
    sheet = r.body.data._id;
    expect(r.body.data.revision.data).toMatchObject({
      drawingCode: 'CNC-01',
      material: 'S45C',
      machine: 'MC-01',
      program: 'O100',
    });
    await command()
      .get(api + '/tool-sheets/' + sheet)
      .set(auth(operator.token))
      .expect(404);
    await command()
      .patch(api + '/tool-sheets/' + sheet)
      .set(auth(operator.token))
      .send({ program: 'BAD' })
      .expect(403);
    await command()
      .patch(api + '/tool-sheets/' + sheet)
      .set(auth(engineer.token))
      .send({ program: 'O200', cycleMinutes: 6 })
      .expect(200);
    const s = await command()
      .get(api + '/stages/' + stage)
      .set(auth(engineer.token))
      .expect(200);
    expect(s.body.data).toMatchObject({ program: 'O200', cycleMinutes: 6 });
  });
  test('ENGINEER xác nhận, ADMIN duyệt, Revision mới giữ bản đã phát hành', async () => {
    const checked = await command()
      .post(api + '/tool-sheets/' + sheet + '/check')
      .set(auth(engineer.token))
      .expect(200);
    expect(checked.body.data.revision.checked.user).toBe(engineer.id);
    await command()
      .post(api + '/tool-sheets/' + sheet + '/approve')
      .set(auth(crib.token))
      .expect(403);
    const approved = await command()
      .post(api + '/tool-sheets/' + sheet + '/approve')
      .set(auth(admin.token))
      .expect(200);
    expect(approved.body.data.revision.approved.user).toBe(admin.id);
    await command()
      .patch(api + '/tool-sheets/' + sheet)
      .set(auth(engineer.token))
      .send({ program: 'BAD' })
      .expect(409);
    await command()
      .post(api + '/tool-sheets/' + sheet + '/revisions')
      .set(auth(engineer.token))
      .send({ description: 'Điều chỉnh', reason: 'Phiên bản thử' })
      .expect(201);
    await command()
      .patch(api + '/tool-sheets/' + sheet)
      .set(auth(engineer.token))
      .send({ program: 'O300' })
      .expect(200);
    const published = await command()
      .get(api + '/tool-sheets/' + sheet)
      .set(auth(operator.token))
      .expect(200);
    expect(published.body.data).toMatchObject({ version: 1, status: 'APPROVED', program: 'O200' });
    const list = await command()
      .get(api + '/tool-sheets/' + sheet + '/operator-list')
      .set(auth(operator.token))
      .expect(200);
    expect(list.body.data.rows[0]).toMatchObject({
      slot: 'T01',
      toolCode: 'EM-10',
      required: 1,
      missingLife: true,
    });
    const listed = await command()
      .get(api + '/tool-sheets?q=O300')
      .set(auth(operator.token))
      .expect(200);
    expect(listed.body.meta.total).toBe(0);
    await command()
      .get(api + '/tool-sheets/' + sheet + '/operator-list/export')
      .set(auth(operator.token))
      .expect(200)
      .expect('Content-Type', /text\/csv/);
    await command()
      .post(api + '/tool-sheets/' + sheet + '/check')
      .set(auth(operator.token))
      .expect(403);
  });
});
describe('Kho dao và quản trị', () => {
  const move = (type: string, quantity: number, unitPrice?: number) =>
    command()
      .post(api + '/inventory/transactions')
      .set(auth(crib.token))
      .send({ toolId: tool, type, quantity, unitPrice });
  test('nhập kho cập nhật giá, xuất đồng thời chỉ một giao dịch thành công', async () => {
    const r = await move('IN', 5, 11000).expect(201);
    expect(r.body.data).toMatchObject({ oldPrice: 10000, unitPrice: 11000, priceDelta: 1000, total: 55000 });
    await move('OUT', 6).expect(409);
    const results = await Promise.all([move('OUT', 4), move('OUT', 4)]);
    expect(results.map((v) => v.status).sort()).toEqual([201, 409]);
    const balance = await command()
      .get(api + '/inventory/' + tool)
      .set(auth(crib.token))
      .expect(200);
    expect(balance.body.data).toMatchObject({ stockNew: 1, stockUsed: 0, stockInUse: 4, low: true });
    const warning = await command()
      .get(api + '/inventory/alerts')
      .set(auth(crib.token))
      .expect(200);
    expect(warning.body.data.some((item: { _id: string }) => item._id === tool)).toBe(true);
  });
  test('thu hồi, loại bỏ đúng ưu tiên và chặn OPERATOR giao dịch', async () => {
    await move('RETURN_USED', 2).expect(201);
    const scrap = await move('SCRAP', 3).expect(201);
    expect(scrap.body.data.after).toEqual({ stockNew: 1, stockUsed: 1, stockInUse: 0 });
    await command()
      .post(api + '/inventory/transactions')
      .set(auth(operator.token))
      .send({ toolId: tool, type: 'OUT', quantity: 1 })
      .expect(403);
  });
  test('xuất theo bộ hỗ trợ idempotency và truy cập bởi thủ kho', async () => {
    const key = randomUUID();
    const send = () =>
      command()
        .post(api + '/tool-sheets/' + sheet + '/batch-issue')
        .set(auth(crib.token))
        .set('Idempotency-Key', key)
        .send({ mode: 'one-per-row' });
    expect((await send().expect(201)).body.data.rows[0]).toMatchObject({ issued: 1, missing: 0 });
    expect((await send().expect(201)).body.data.replayed).toBe(true);
    const stock = await command()
      .get(api + '/inventory/' + tool)
      .set(auth(crib.token))
      .expect(200);
    expect(stock.body.data).toMatchObject({ stockNew: 0, stockUsed: 1, stockInUse: 1 });
  });
  test('đổi mã dao giữ liên kết; ENGINEER không thể sửa kho', async () => {
    await command()
      .post(api + '/inventory/transactions')
      .set(auth(engineer.token))
      .send({ toolId: tool, type: 'OUT', quantity: 1 })
      .expect(403);
    await command()
      .patch(api + '/tools/' + tool)
      .set(auth(engineer.token))
      .send({ code: 'EM-10-V2' })
      .expect(200);
    const linked = await command()
      .get(api + '/tool-sheets/' + sheet + '/operator-list')
      .set(auth(operator.token))
      .expect(200);
    expect(linked.body.data.rows[0]).toMatchObject({ toolId: tool, toolCode: 'EM-10', available: 1 });
    await move('RETURN_USED', 2).expect(409);
    const summary = await command()
      .get(api + '/inventory/summary')
      .set(auth(admin.token))
      .expect(200);
    expect(summary.body.data).toMatchObject({ newValue: 0, stockInUse: 1 });
  });
  test('sửa bản vẽ và công đoạn, tạo Ver mới giữ lịch sử', async () => {
    await command()
      .patch(api + '/drawings/' + drawing)
      .set(auth(engineer.token))
      .send({ customerName: 'Khách nội bộ' })
      .expect(200);
    const extra = await command()
      .post(api + '/drawing-versions/' + version + '/stages')
      .set(auth(engineer.token))
      .send({ group: 'OQC_XUAT', name: 'Đo kiểm' })
      .expect(201);
    await command()
      .patch(api + '/stages/' + extra.body.data._id)
      .set(auth(engineer.token))
      .send({ name: 'Đo kiểm OQC', fixtureCost: 1200 })
      .expect(200);
    await command()
      .delete(api + '/stages/' + extra.body.data._id)
      .set(auth(engineer.token))
      .expect(200);
    const next = await command()
      .post(api + '/drawings/' + drawing + '/versions')
      .set(auth(engineer.token))
      .send({ changeNote: 'Cập nhật thiết kế' })
      .expect(201);
    expect(next.body.data.version).toBe(2);
    const stages = await command()
      .get(api + '/drawing-versions/' + next.body.data._id + '/stages')
      .set(auth(engineer.token))
      .expect(200);
    expect(stages.body.data).toHaveLength(2);
    expect(
      stages.body.data.every(
        (item: { sheet?: string; status: string }) => !item.sheet && item.status === 'PENDING',
      ),
    ).toBe(true);
  });
  test('backup có schema và giữ bản ghi đang tồn tại, không lộ thông tin bí mật', async () => {
    await command()
      .get(api + '/backups/export')
      .set(auth(operator.token))
      .expect(403);
    const backup = await command()
      .get(api + '/backups/export')
      .set(auth(admin.token))
      .expect(200);
    expect(backup.body.format).toBe('nakano-cnc');
    expect(JSON.stringify(backup.body)).not.toMatch(/passwordHash|refreshToken|JWT_|mongodb\+srv/i);
    const preview = await command()
      .post(api + '/backups/validate')
      .set(auth(admin.token))
      .send(backup.body)
      .expect(200);
    expect(preview.body.data.conflicts).toBe(0);
    await command()
      .post(api + '/backups/restore')
      .set(auth(admin.token))
      .send({ backup: backup.body, confirmation: 'INVALID' })
      .expect(422);
    const restored = await command()
      .post(api + '/backups/restore')
      .set(auth(admin.token))
      .send({ backup: backup.body, confirmation: 'RESTORE' })
      .expect(200);
    expect(restored.body.data.inserted).toBe(0);
  });
  test('migration HTML dry-run không lưu dữ liệu hoặc nhập mật khẩu cũ', async () => {
    const legacy = {
      exportedAt: '2026-12-03T02:00:00.000Z',
      drawingsDB: [],
      partsDB: [],
      toolsDB: {
        LEGACY_EM: {
          code: 'LEGACY_EM',
          Machine: 'PHAY',
          Function: 'EM',
          D: 8,
          Z: 2,
          stockNew: 3,
          stockUsed: 0,
          stockInUse: 0,
        },
      },
      txLogs: [],
      usersDB: [
        { username: 'old', fullName: 'Nhân viên cũ', role: 'OPERATOR', password: 'never-store-this' },
      ],
    };
    const preview = await command()
      .post(api + '/backups/migration/validate')
      .set(auth(admin.token))
      .send(legacy)
      .expect(200);
    expect(preview.body.data.accounts).toHaveLength(1);
    expect(JSON.stringify(preview.body)).not.toContain('never-store-this');
    const before = await command()
      .get(api + '/tools?q=LEGACY_EM')
      .set(auth(admin.token))
      .expect(200);
    expect(before.body.meta.total).toBe(0);
    const restore = await command()
      .post(api + '/backups/migration/restore')
      .set(auth(admin.token))
      .send({ backup: legacy, confirmation: 'RESTORE' })
      .expect(200);
    expect(restore.body.data.inserted).toBe(2);
    const after = await command()
      .get(api + '/inventory?q=LEGACY_EM')
      .set(auth(admin.token))
      .expect(200);
    expect(after.body.data[0]).toMatchObject({ stockNew: 3, stockUsed: 0, stockInUse: 0 });
  });
  test('tài khoản lưu trữ vẫn hiện ở Tất cả và Vô hiệu hóa, chỉ đăng nhập lại sau khi được kích hoạt', async () => {
    const address = 'archive-check@nakano.test';
    const code = 'ARCHIVE-CHECK';
    const headers = auth(admin.token);
    await command()
      .post(api + '/users')
      .set(headers)
      .send({
        employeeCode: code,
        name: 'Tài khoản kiểm thử lưu trữ',
        email: address,
        role: 'OPERATOR',
        mode: 'temporary',
        temporaryPassword: initial,
      })
      .expect(201);
    const session = await login(address);
    const path = api + '/users/' + session.id;
    const before = (
      await command()
        .get(api + '/users/summary')
        .set(headers)
        .expect(200)
    ).body.data;
    await command().delete(path).set(headers).expect(200);
    for (const status of [undefined, 'DISABLED', 'ACTIVE', 'LOCKED', 'PENDING_ACTIVATION']) {
      const query = status ? { q: code, status } : { q: code };
      const list = await command()
        .get(api + '/users')
        .set(headers)
        .query(query)
        .expect(200);
      if (!status || status === 'DISABLED') {
        expect(list.body.data).toEqual([expect.objectContaining({ _id: session.id, status: 'DISABLED' })]);
      } else {
        expect(list.body.meta.total).toBe(0);
      }
    }
    const detail = await command().get(path).set(headers).expect(200);
    expect(detail.body.data.status).toBe('DISABLED');
    const summary = (
      await command()
        .get(api + '/users/summary')
        .set(headers)
        .expect(200)
    ).body.data;
    expect(summary.total).toBe(before.total);
    expect(summary.byStatus.DISABLED).toBe((before.byStatus.DISABLED ?? 0) + 1);
    await command()
      .get(api + '/auth/me')
      .set(auth(session.token))
      .expect(401);
    await command()
      .post(api + '/auth/login')
      .set('Origin', origin)
      .send({ email: address, password: initial })
      .expect(401);
    await command()
      .patch(path + '/status')
      .set(headers)
      .send({ status: 'ACTIVE' })
      .expect(200);
    expect((await login(address)).id).toBe(session.id);
    await command()
      .get(api + '/auth/me')
      .set(auth(session.token))
      .expect(401);
  });
  test('khóa nhân viên làm mất quyền ngay sau khi gỡ nhật ký hoạt động', async () => {
    await command()
      .patch(api + '/users/' + operator.id + '/status')
      .set(auth(admin.token))
      .send({ status: 'LOCKED' })
      .expect(200);
    await command()
      .get(api + '/tools')
      .set(auth(operator.token))
      .expect(401);
    await command()
      .post(api + '/auth/refresh')
      .set('Origin', origin)
      .set('Cookie', operator.cookie)
      .expect(401);
    await command()
      .post(api + '/auth/login')
      .set('Origin', origin)
      .send({ email: 'operator@nakano.test', password: 'Changed-Loc@l-48!' })
      .expect(401);
    await command()
      .get(api + '/audit-logs')
      .set(auth(admin.token))
      .expect(404);
    await command().get(`${api}/users/${operator.id}/activity`).set(auth(admin.token)).expect(404);
    const docs = await command().get('/api-docs/openapi.json').expect(200);
    expect(docs.body.paths).not.toHaveProperty('/audit-logs');
    expect(docs.body.paths).not.toHaveProperty('/users/{id}/activity');
    const activityCollections = await mongoose.connection
      .db!.listCollections({ name: 'audit_logs' }, { nameOnly: true })
      .toArray();
    expect(activityCollections).toHaveLength(0);
  });
});
