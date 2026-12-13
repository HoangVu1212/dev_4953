import { renderMail } from '../src/config/mail-template';

test('email HTML hiển thị văn bản an toàn và giữ nguyên nội dung cho bản văn bản', () => {
  const origin = 'http://localhost:5173';
  const password = 'Example<&>"-1234';
  const account = renderMail('account', 'employee@example.test', origin, { temporaryPassword: password });
  expect(account.html).not.toContain(password);
  expect(account.html).toContain('Example&lt;&amp;&gt;&quot;-1234');
  expect(account.text).toContain(password);

  const unsafe = renderMail('forgot', 'employee@example.test', origin, 'javascript:alert(1)');
  expect(unsafe.html).not.toContain('href=');
  expect(unsafe.text).not.toContain('javascript:');
});

test('đưa tên đơn vị và Liên hệ hỗ trợ vào email với mã hóa HTML phù hợp', () => {
  const origin = 'http://localhost:5173';
  const link = origin + '/activate-account#token=example';
  const branding = { workspaceName: '  Xưởng <CNC>\r\n Bắc & Nam  ', contact: '  <Kỹ thuật> & hỗ trợ  ' };
  const email = renderMail('activation', 'employee@example.test', origin, link, branding);

  expect(email.senderName).toBe('Xưởng <CNC> Bắc & Nam');
  expect(email.subject).toBe('Kích hoạt tài khoản Xưởng <CNC> Bắc & Nam');
  expect(email.html).toContain('Xưởng &lt;CNC&gt; Bắc &amp; Nam');
  expect(email.html).toContain('Liên hệ hỗ trợ:</strong> &lt;Kỹ thuật&gt; &amp; hỗ trợ');
  expect(email.html).not.toContain('<CNC>');
  expect(email.html).toContain(`href="${link}"`);
  expect(email.text).toContain('Xưởng <CNC> Bắc & Nam');
  expect(email.text).toContain('Liên hệ hỗ trợ: <Kỹ thuật> & hỗ trợ');
});

test('giữ nhận diện mặc định nếu chưa có tên đơn vị và ẩn đầu mối trống', () => {
  const email = renderMail('locked', 'employee@example.test', 'http://localhost:5173', undefined, {
    workspaceName: ' ',
    contact: ' ',
  });

  expect(email.senderName).toBe('Nakano Precision CNC');
  expect(email.subject).toBe('Tài khoản của bạn đã bị khóa');
  expect(email.text).toContain('Nakano Precision · Chi nhánh Quảng Nam');
  expect(email.text).not.toContain('Liên hệ hỗ trợ');
  expect(email.html).not.toContain('Liên hệ hỗ trợ');
});
