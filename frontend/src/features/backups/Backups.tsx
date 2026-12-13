import { useState } from 'react';
import { ArchiveRestore, DatabaseBackup, History, Mail, ScanSearch, Settings2 } from 'lucide-react';
import { useCommandMutation, useReadQuery, type Row } from '../../shared/api/api';
import { Form } from '../../shared/form';
import {
  Action,
  Download,
  ErrorState,
  Grid,
  Heading,
  ListTable,
  Loading,
  Modal,
  Panel,
  Status,
  text,
  timestamp,
} from '../../shared/ui';
import styles from './Backups.module.css';

const mailOutcomes = {
  SENT: { label: 'Đã gửi', status: 'done' },
  FAILED: { label: 'Gửi lỗi', status: 'scrap' },
  UNCONFIGURED: { label: 'Chưa cấu hình', status: 'pending' },
};

export function Backups() {
  const [file, setFile] = useState<File>(),
    [backup, setBackup] = useState<unknown>(),
    [local, setLocal] = useState(''),
    [confirm, setConfirm] = useState(false),
    [phrase, setPhrase] = useState(''),
    [legacy, setLegacy] = useState(false);
  const [preview, p] = useCommandMutation(),
    [restore, r] = useCommandMutation();
  const report = p.data?.data as
    | {
        version: number;
        conflicts: number;
        collections: Array<{ collection: string }>;
        warnings?: string[];
        accounts?: Array<{ username: string; fullName: string; email: string; role: string }>;
      }
    | undefined;
  return (
    <>
      <Heading
        title="Sao lưu & khôi phục"
        description="Xuất dữ liệu nghiệp vụ và khôi phục các bản ghi còn thiếu."
        actions={
          <Download url="/backups/export" name="nakano-cnc-backup.json">
            Tải bản sao lưu
          </Download>
        }
      />
      <Panel
        title={
          <>
            <DatabaseBackup size={18} /> Khôi phục dữ liệu
          </>
        }
      >
        <div className={styles.upload}>
          <label>
            Gói dữ liệu JSON
            <input
              type="file"
              accept=".json,application/json"
              onChange={(e) => {
                setFile(e.target.files?.[0]);
                setBackup(undefined);
                setLocal('');
                p.reset();
                r.reset();
              }}
            />
            <small>Chọn tệp .json có dung lượng tối đa 20 MB.</small>
          </label>
          <div className="actions">
            <button
              disabled={!file || p.isLoading}
              onClick={async () => {
                if (!file) return;
                if (file.size > 20 * 1024 * 1024) {
                  setLocal('Gói vượt giới hạn 20 MB.');
                  return;
                }
                try {
                  setLocal('');
                  const values = JSON.parse(await file.text());
                  const old = Boolean(
                    values && typeof values === 'object' && Object.hasOwn(values, 'toolsDB'),
                  );
                  setLegacy(old);
                  setBackup(values);
                  await preview({
                    url: old ? '/backups/migration/validate' : '/backups/validate',
                    body: values,
                  });
                } catch {
                  setLocal('Tệp JSON không hợp lệ.');
                }
              }}
            >
              <ScanSearch size={16} />
              {p.isLoading ? 'Đang kiểm tra…' : 'Kiểm tra dữ liệu'}
            </button>
            <button
              className="primary"
              disabled={!backup || !report || report.conflicts > 0 || r.isLoading}
              onClick={() => {
                setPhrase('');
                setConfirm(true);
              }}
            >
              <ArchiveRestore size={16} />
              Khôi phục
            </button>
          </div>
        </div>
        {local && (
          <div className="feedback failure" role="alert">
            {local}
          </div>
        )}
        {p.error && <ErrorState error={p.error} />}
        {report && (
          <section className={styles.report}>
            <div className={styles.reportHeading}>
              <h3>Kết quả kiểm tra</h3>
              <span>Phiên bản {report.version}</span>
              <span className={'status ' + (report.conflicts ? 'status-scrap' : 'status-done')}>
                {report.conflicts ? report.conflicts + ' xung đột' : 'Không có xung đột'}
              </span>
            </div>
            <Grid
              rows={report.collections.map((item) => ({ ...item, _id: item.collection }))}
              columns={[
                { key: 'collection', title: 'Nhóm dữ liệu' },
                { key: 'total', title: 'Số bản ghi' },
                { key: 'existing', title: 'Đã tồn tại' },
                { key: 'insert', title: 'Thêm mới' },
                { key: 'conflict', title: 'Xung đột' },
              ]}
            />
          </section>
        )}
        {report?.warnings?.map((warning) => (
          <div key={warning} className="feedback warning">
            {warning}
          </div>
        ))}
        {Boolean(report?.accounts?.length) && (
          <section className={styles.report}>
            <h3>Tài khoản trong gói cũ</h3>
            <Grid
              rows={(report?.accounts ?? []).map((a, i) => ({ ...a, _id: String(i) }))}
              columns={[
                { key: 'username', title: 'Tài khoản cũ' },
                { key: 'fullName', title: 'Họ tên' },
                { key: 'email', title: 'Email' },
                { key: 'role', title: 'Vai trò cũ' },
              ]}
            />
          </section>
        )}
        {r.data && (
          <div className="feedback success">Đã khôi phục {text((r.data.data as Row).inserted)} bản ghi.</div>
        )}
      </Panel>
      <ListTable
        url="/backups/history"
        tag="Backup"
        title={
          <>
            <History size={18} /> Lịch sử sao lưu
          </>
        }
        empty="Chưa có lần sao lưu hoặc khôi phục phù hợp"
        columns={[
          { key: 'createdAt', title: 'Thời gian', sortable: true, cell: (r) => timestamp(r.createdAt) },
          {
            key: 'action',
            title: 'Thao tác',
            sortable: true,
            cell: (r) =>
              ({ EXPORT: 'Xuất bản sao lưu', RESTORE: 'Khôi phục' })[text(r.action)] ?? text(r.action),
          },
          { key: 'count', title: 'Số bản ghi', sortable: true },
          { key: 'outcome', title: 'Kết quả', cell: (r) => <Status value={r.outcome} /> },
          { key: 'actor', title: 'Người thực hiện' },
        ]}
      />
      {confirm && (
        <Modal title="Xác nhận khôi phục" onClose={() => setConfirm(false)}>
          <p>Thao tác này sẽ thêm dữ liệu vào cơ sở dữ liệu của xưởng.</p>
          <label>
            Nhập RESTORE để xác nhận
            <input autoComplete="off" value={phrase} onChange={(e) => setPhrase(e.target.value)} />
          </label>
          {r.error && <ErrorState error={r.error} />}
          <div className="actions form-footer">
            <button onClick={() => setConfirm(false)}>Hủy</button>
            <button
              className="danger"
              disabled={phrase !== 'RESTORE' || r.isLoading}
              onClick={async () => {
                const result = await restore({
                  url: legacy ? '/backups/migration/restore' : '/backups/restore',
                  body: { backup, confirmation: phrase },
                  invalidate: [
                    'Backup',
                    'Drawings',
                    'Stages',
                    'Tools',
                    'Sheets',
                    'Stock',
                    'Dashboard',
                    'Modes',
                  ],
                });
                if (result.data) {
                  setConfirm(false);
                  p.reset();
                }
              }}
            >
              Xác nhận khôi phục
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
export function Settings() {
  const req = useReadQuery({ url: '/system/settings', tag: 'Settings' }),
    [save, state] = useCommandMutation();
  return (
    <>
      <Heading
        title="Thiết lập hệ thống"
        description="Cập nhật thông tin đơn vị và theo dõi việc gửi email."
      />
      <Panel
        title={
          <>
            <Settings2 size={18} /> Thông tin đơn vị
          </>
        }
      >
        
        {req.isLoading ? (
          <Loading />
        ) : req.error ? (
          <ErrorState error={req.error} />
        ) : (
          <Form
            values={(req.data?.data ?? {}) as Row}
            fields={[
              { key: 'workspaceName', label: 'Tên đơn vị' },
              { key: 'contact', label: 'Liên hệ hỗ trợ' },
            ]}
            busy={state.isLoading}
            error={state.error}
            onSubmit={async (body) => {
              await save({
                url: '/system/settings',
                method: 'PATCH',
                body: { workspaceName: body.workspaceName ?? '', contact: body.contact ?? '' },
                invalidate: ['Settings'],
              });
            }}
          />
        )}
        {state.isSuccess && <div className="feedback success">Đã lưu thiết lập.</div>}
      </Panel>
      <ListTable
        url="/system/mail"
        tag="Settings"
        title={
          <>
            <Mail size={18} /> Trạng thái gửi email
          </>
        }
        empty="Chưa có email phù hợp với bộ lọc"
        filters={[
          {
            key: 'outcome',
            label: 'Kết quả',
            options: Object.entries(mailOutcomes).map(([value, outcome]) => ({
              value,
              label: outcome.label,
            })),
          },
        ]}
        columns={[
          { key: 'recipient', title: 'Người nhận', sortable: true },
          { key: 'template', title: 'Loại email', sortable: true },
          {
            key: 'outcome',
            title: 'Kết quả',
            sortable: true,
            cell: (r) => {
              const outcome = mailOutcomes[text(r.outcome) as keyof typeof mailOutcomes];
              return outcome ? (
                <span className={'status status-' + outcome.status}>{outcome.label}</span>
              ) : (
                text(r.outcome)
              );
            },
          },
          { key: 'lastAttempt', title: 'Lần gửi gần nhất', cell: (r) => timestamp(r.lastAttempt) },
          { key: 'attempts', title: 'Số lần' },
          {
            key: 'retry',
            title: 'Gửi lại',
            cell: (r) =>
              r.outcome === 'SENT' ? null : r.retryable ? (
                <Action
                  command={{ url: '/system/mail/' + r._id + '/retry', invalidate: ['Settings'] }}
                  confirm="Gửi lại thông báo đến địa chỉ này?"
                >
                  Gửi lại
                </Action>
              ) : (
                <span>Tạo liên kết mới từ trang tài khoản</span>
              ),
          },
        ]}
      />
    </>
  );
}
