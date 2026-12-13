import { useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ClipboardList,
  FileSpreadsheet,
  FileUp,
  Plus,
  Send,
  Trash2,
  UsersRound,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Download, Empty, ErrorState, labels, Panel, RouteButton } from '../../shared/ui';
import { AccountHeader } from './AccountHeader';
import {
  employeeRoles,
  type EmployeeDraft,
  type InvitationResult,
  useInviteEmployeesMutation,
  usePreviewEmployeeExcelMutation,
} from './users.api';
import styles from './Users.module.css';

const limit = 30;
const empty: EmployeeDraft = { employeeCode: '', name: '', email: '', phone: '', department: '', role: '' };
const fields = [
  { key: 'employeeCode', label: 'Mã nhân viên', required: true },
  { key: 'name', label: 'Họ và tên', required: true },
  { key: 'email', label: 'Email', required: true },
  { key: 'phone', label: 'Số điện thoại', required: false },
  { key: 'department', label: 'Bộ phận', required: false },
] as const;
type Entry = { id: number; employee: EmployeeDraft };

export function BulkInvite() {
  const nextId = useRef(1);
  const fileInput = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<Entry[]>([{ id: 0, employee: empty }]);
  const [note, setNote] = useState('');
  const [preview, read] = usePreviewEmployeeExcelMutation();
  const [invite, batch] = useInviteEmployeesMutation();
  const busy = read.isLoading || batch.isLoading;
  const results = batch.data?.data;

  function entry(employee: EmployeeDraft): Entry {
    return { id: nextId.current++, employee };
  }

  async function importFile(file: File) {
    setNote('');
    try {
      const { data } = await preview(file).unwrap();
      const onlyBlankRow =
        rows.length === 1 && Object.values(rows[0].employee).every((value) => !value.trim());
      const existing = onlyBlankRow ? [] : rows;
      if (existing.length + data.length > limit) {
        setNote(`Danh sách chỉ nhận tối đa ${limit} nhân viên mỗi lượt. Hãy bớt dòng rồi chọn lại tệp.`);
        return;
      }
      setRows([...existing, ...data.map(entry)]);
    } catch {
      // Request errors appear next to the import controls.
    }
  }

  function change(id: number, key: keyof EmployeeDraft, value: string) {
    setRows(
      rows.map((row) => (row.id === id ? { ...row, employee: { ...row.employee, [key]: value } } : row)),
    );
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || rows.length === 0) return;
    setNote('');
    void invite(rows.map(({ employee }) => employee));
  }

  function reset(entries: Entry[]) {
    setRows(entries.length ? entries : [entry(empty)]);
    batch.reset();
    read.reset();
    setNote('');
  }

  return (
    <>
      <AccountHeader
        icon={UsersRound}
        title="Mời nhân viên hàng loạt"
        description="Nhập danh sách nhân viên hoặc nạp Excel để gửi liên kết kích hoạt tài khoản."
        actions={
          <RouteButton to="/users">
            <ArrowLeft size={16} /> Về danh sách tài khoản
          </RouteButton>
        }
      />
      {results ? (
        <BatchResults
          results={results}
          rows={rows}
          onRetry={() => reset(rows.filter((_, index) => results[index].status !== 'CREATED'))}
          onRestart={() => reset([])}
        />
      ) : (
        <Panel
          title={
            <>
              <ClipboardList size={18} aria-hidden="true" /> Danh sách mời
            </>
          }
        >
          <div className={styles.importBar}>
            <div className={styles.importIdentity}>
              <span className={styles.methodIcon} aria-hidden="true">
                <FileSpreadsheet size={24} />
              </span>
              <div>
                <h3>Nhập danh sách từ Excel</h3>
                <p className={styles.hint}>Nạp tệp .xlsx theo mẫu để điền nhanh thông tin nhân viên.</p>
              </div>
            </div>
            <div className="actions">
              <Download url="/users/invite-bulk/template" name="mau-moi-nhan-vien.xlsx">
                Tải mẫu Excel
              </Download>
              <button type="button" disabled={busy} onClick={() => fileInput.current?.click()}>
                <FileUp size={17} />
                {read.isLoading ? 'Đang đọc tệp…' : 'Nạp Excel'}
              </button>
              <input
                ref={fileInput}
                type="file"
                aria-label="Tệp Excel danh sách nhân viên"
                accept=".xlsx"
                hidden
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  if (file) void importFile(file);
                }}
              />
            </div>
            <details className={styles.importTips}>
              <summary>Yêu cầu định dạng Excel</summary>
              <p className={styles.hint}>
                Dùng định dạng Văn bản cho mã nhân viên và số điện thoại để giữ số 0 ở đầu. Vai trò nhận mã{' '}
                {employeeRoles.join(', ')} hoặc tên tiếng Việt như trong danh sách chọn. QC tương ứng với Thủ
                kho dao / QC.
              </p>
            </details>
            {read.error && <ErrorState error={read.error} />}
            {note && (
              <div className="feedback failure" role="alert">
                {note}
              </div>
            )}
          </div>
          <form onSubmit={submit} noValidate>
            {rows.length === 0 ? (
              <Empty>Danh sách đang trống. Thêm dòng hoặc nạp Excel để tiếp tục.</Empty>
            ) : (
              <div
                className={`table-scroll ${styles.inviteTableRegion}`}
                tabIndex={0}
                role="region"
                aria-label="Danh sách mời nhân viên"
              >
                <table className={`data-table ${styles.inviteTable}`} role="table">
                  <thead role="rowgroup">
                    <tr role="row">
                      {fields.map(({ key, label, required }) => (
                        <th key={key} role="columnheader" scope="col">
                          {label}
                          {required && ' *'}
                        </th>
                      ))}
                      <th role="columnheader" scope="col">
                        Vai trò *
                      </th>
                      <th role="columnheader" scope="col">
                        Thao tác
                      </th>
                    </tr>
                  </thead>
                  <tbody role="rowgroup">
                    {rows.map(({ id, employee }, index) => (
                      <tr key={id} role="row">
                        {fields.map(({ key, label, required }) => (
                          <td key={key} role="cell">
                            <span className={styles.mobileFieldLabel} aria-hidden="true">
                              {label}
                              {required && ' *'}
                            </span>
                            <input
                              aria-label={`${label}, dòng ${index + 1}`}
                              aria-required={required}
                              type={key === 'email' ? 'email' : key === 'phone' ? 'tel' : 'text'}
                              maxLength={key === 'email' ? 254 : 180}
                              disabled={busy}
                              value={employee[key]}
                              onChange={(event) => change(id, key, event.target.value)}
                            />
                          </td>
                        ))}
                        <td role="cell">
                          <span className={styles.mobileFieldLabel} aria-hidden="true">
                            Vai trò *
                          </span>
                          <select
                            aria-label={`Vai trò, dòng ${index + 1}`}
                            aria-required="true"
                            disabled={busy}
                            value={employee.role}
                            onChange={(event) => change(id, 'role', event.target.value)}
                          >
                            <option value="">Chọn vai trò</option>
                            {employee.role && !employeeRoles.includes(employee.role) && (
                              <option value={employee.role} disabled>
                                {employee.role}
                              </option>
                            )}
                            {employeeRoles.map((role) => (
                              <option key={role} value={role}>
                                {labels[role]}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className={styles.removeCell} role="cell">
                          <button
                            type="button"
                            className="danger"
                            aria-label={`Xóa dòng ${index + 1}`}
                            title={`Xóa dòng ${index + 1}`}
                            disabled={busy}
                            onClick={() => {
                              setRows(rows.filter((row) => row.id !== id));
                              setNote('');
                            }}
                          >
                            <Trash2 size={16} />
                            <span className={styles.mobileFieldLabel} aria-hidden="true">
                              Xóa dòng
                            </span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {batch.error && <ErrorState error={batch.error} />}
            <div className={styles.inviteFooter}>
              <div className="actions">
                <button
                  type="button"
                  disabled={busy || rows.length >= limit}
                  onClick={() => setRows([...rows, entry(empty)])}
                >
                  <Plus size={16} /> Thêm dòng
                </button>
                <span className={styles.hint}>
                  {rows.length}/{limit} nhân viên
                </span>
              </div>
              <button type="submit" className="primary" disabled={busy || rows.length === 0}>
                <Send size={16} /> {batch.isLoading ? 'Đang tạo tài khoản và gửi email…' : 'Gửi lời mời'}
              </button>
            </div>
          </form>
        </Panel>
      )}
    </>
  );
}

function BatchResults({
  results,
  rows,
  onRetry,
  onRestart,
}: {
  results: InvitationResult[];
  rows: Entry[];
  onRetry: () => void;
  onRestart: () => void;
}) {
  const created = results.filter((item) => item.status === 'CREATED').length;
  const sent = results.filter((item) => item.status === 'CREATED' && item.emailDelivery === 'SENT').length;
  return (
    <Panel title="Kết quả gửi lời mời">
      <dl className={styles.batchStats} aria-label="Tổng hợp lời mời">
        <div>
          <dt>Tài khoản đã tạo</dt>
          <dd>
            {created}/{results.length}
          </dd>
        </div>
        <div>
          <dt>Email đã gửi</dt>
          <dd>{sent}</dd>
        </div>
        <div>
          <dt>Dòng chưa tạo</dt>
          <dd>{results.length - created}</dd>
        </div>
      </dl>
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Kết quả gửi lời mời">
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">Dòng</th>
              <th scope="col">Mã nhân viên</th>
              <th scope="col">Email</th>
              <th scope="col">Kết quả</th>
            </tr>
          </thead>
          <tbody>
            {results.map((item) => {
              const { employee } = rows[item.row - 1];
              return (
                <tr key={item.row}>
                  <td>{item.row}</td>
                  <td>{employee.employeeCode || '—'}</td>
                  <td>{employee.email || '—'}</td>
                  <td>
                    {item.status === 'CREATED' ? (
                      <div className={styles.resultCell}>
                        <span>
                          {item.emailDelivery === 'SENT'
                            ? 'Đã gửi liên kết kích hoạt'
                            : item.emailDelivery === 'UNCONFIGURED'
                              ? 'Đã tạo tài khoản · Email chưa được cấu hình'
                              : 'Đã tạo tài khoản · Gửi email thất bại'}
                        </span>
                        <Link to={'/users/' + item.userId}>Xem tài khoản</Link>
                      </div>
                    ) : (
                      item.message
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="actions form-footer">
        {created < results.length && (
          <button type="button" className="primary" onClick={onRetry}>
            Sửa dòng chưa tạo
          </button>
        )}
        <button type="button" onClick={onRestart}>
          Mời thêm nhân viên
        </button>
      </div>
    </Panel>
  );
}
