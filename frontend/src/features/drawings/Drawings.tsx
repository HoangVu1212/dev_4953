import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, FileStack, FileText, Pencil, Plus, Workflow } from 'lucide-react';
import { useCommandMutation, useReadQuery, type Row } from '../../shared/api/api';
import { Form, type Field } from '../../shared/form';
import { PermissionGuard, RoleGuard } from '../../shared/guards';
import {
  Action,
  Definition,
  Download,
  ErrorState,
  Grid,
  Heading,
  ListTable,
  Loading,
  Modal,
  Panel,
  RouteButton,
  Status,
  labels,
  money,
  options,
  text,
  timestamp,
  type Column,
} from '../../shared/ui';
const levels = options(['D1', 'D2', 'D3', 'D4']),
  status = options(['PENDING', 'IN_PROGRESS', 'DONE']);
export const drawingFields: Field[] = [
  { key: 'managementCode', label: 'Mã quản lý', required: true },
  { key: 'code', label: 'Mã bản vẽ', required: true },
  { key: 'name', label: 'Tên bản vẽ', required: true },
  { key: 'customerCode', label: 'Mã khách hàng' },
  { key: 'customerName', label: 'Tên khách hàng' },
  { key: 'quotationNo', label: 'Số báo giá' },
  { key: 'difficulty', label: 'Cấp độ khó', options: levels, required: true },
  { key: 'unitPriceUsd', label: 'Đơn giá thành phẩm (USD)', type: 'number' },
  { key: 'netRevenueUsd', label: 'Doanh thu thuần (USD)', type: 'number' },
  { key: 'material', label: 'Mã vật liệu' },
  { key: 'blankSize', label: 'Kích thước phôi' },
  { key: 'quoteMinutes', label: 'Tổng thời gian báo giá (phút)', type: 'number' },
  { key: 'status', label: 'Trạng thái triển khai', options: status },
  { key: 'warning', label: 'Cảnh báo' },
  { key: 'changeNote', label: 'Nội dung thay đổi', type: 'textarea' },
];
const metrics: Array<[string, string]> = [
  ['opCount', 'Nguyên công'],
  ['totalSetup', 'Setting (phút)'],
  ['totalCycle', 'Gia công (phút)'],
  ['totalClamp', 'Gá đặt (phút)'],
  ['totalToolFixtureCost', 'Dao và đồ gá (VND)'],
  ['totalWearPerPcs', 'Hao mòn / SP (VND)'],
];
const columns: Column[] = [
  { key: 'managementCode', title: 'Mã quản lý' },
  {
    key: 'code',
    title: 'Mã bản vẽ',
    sortable: true,
    cell: (r) => (
      <Link to={'/drawings/' + r._id} className="mono">
        {text(r.code)}
      </Link>
    ),
  },
  { key: 'name', title: 'Tên bản vẽ', sortable: true },
  { key: 'customerCode', title: 'Mã khách hàng', sortable: true },
  { key: 'customerName', title: 'Khách hàng' },
  { key: 'quotationNo', title: 'Số báo giá' },
  { key: 'difficulty', title: 'Độ khó', sortable: true },
  { key: 'unitPriceUsd', title: 'Đơn giá (USD)', sortable: true },
  { key: 'netRevenueUsd', title: 'Doanh thu (USD)', sortable: true },
  { key: 'version', title: 'Ver', sortable: true },
  { key: 'material', title: 'Vật liệu' },
  { key: 'blankSize', title: 'Phôi' },
  { key: 'quoteMinutes', title: 'Báo giá (phút)' },
  { key: 'changeNote', title: 'Nội dung thay đổi' },
  { key: 'warning', title: 'Cảnh báo' },
  ...metrics.map(([key, title]) => ({ key, title, cell: (r: Row) => money(r[key]) })),
  { key: 'status', title: 'Trạng thái', sortable: true, cell: (r) => <Status value={r.status} /> },
  {
    key: 'stages',
    title: 'Công đoạn',
    cell: (r) => <Link to={'/drawings/' + r._id + '/stages'}>Mở chuỗi</Link>,
  },
];
export function Drawings() {
  const [open, setOpen] = useState(false),
    nav = useNavigate();
  return (
    <>
      <Heading
        title="Bản vẽ sản xuất"
        description="Quản lý phiên bản bản vẽ, báo giá và tiến độ công đoạn."
        actions={
          <PermissionGuard permission="EDIT_PROCESS">
            <button className="primary" onClick={() => setOpen(true)}>
              <Plus size={16} />
              Thêm bản vẽ
            </button>
          </PermissionGuard>
        }
      />
      <ListTable
        url="/drawings"
        tag="Drawings"
        title={
          <>
            <FileStack size={18} /> Danh mục bản vẽ
          </>
        }
        searchPlaceholder="Tìm mã bản vẽ, mã quản lý hoặc tên bản vẽ…"
        empty="Chưa có bản vẽ phù hợp với bộ lọc"
        columns={columns}
        filters={[
          { key: 'customer', label: 'Khách hàng' },
          { key: 'difficulty', label: 'Độ khó', options: levels },
          { key: 'status', label: 'Triển khai', options: status },
        ]}
        exportUrl="/drawings/export"
      />
      {open && (
        <DrawingForm onClose={() => setOpen(false)} onComplete={(row) => nav('/drawings/' + row._id)} />
      )}
    </>
  );
}
function DrawingForm({
  drawing,
  revision,
  onClose,
  onComplete,
}: {
  drawing?: Row;
  revision?: boolean;
  onClose: () => void;
  onComplete?: (row: Row) => void;
}) {
  const [file, setFile] = useState<File>(),
    [clear, setClear] = useState(false);
  const [save, state] = useCommandMutation(),
    [upload, fileState] = useCommandMutation();
  const fields = revision
    ? drawingFields
        .filter((f) => f.key !== 'managementCode')
        .map((f) => (f.key === 'changeNote' ? { ...f, required: true } : f))
    : drawingFields;
  return (
    <Modal
      title={revision ? 'Tạo phiên bản bản vẽ mới' : drawing ? 'Cập nhật bản vẽ' : 'Thêm bản vẽ'}
      onClose={onClose}
    >
      <Form
        fields={fields}
        values={
          revision ? { ...drawing, changeNote: '' } : (drawing ?? { difficulty: 'D1', status: 'PENDING' })
        }
        busy={state.isLoading || fileState.isLoading}
        error={state.error ?? fileState.error}
        onSubmit={async (values) => {
          let attachmentId: string | null | undefined = clear ? null : undefined;
          if (file) {
            const multi = new FormData();
            multi.append('file', file);
            const result = await upload({ url: '/drawings/attachments', body: multi });
            if (!result.data) return;
            attachmentId = (result.data.data as Row)._id;
          }
          const result = await save({
            url: drawing ? '/drawings/' + drawing._id + (revision ? '/versions' : '') : '/drawings',
            method: drawing && !revision ? 'PATCH' : 'POST',
            body: { ...values, ...(attachmentId !== undefined && { attachmentId }) },
            invalidate: ['Drawings', 'Stages', 'Sheets', 'Dashboard'],
          });
          if (result.data) {
            onClose();
            onComplete?.(result.data.data as Row);
          }
        }}
      >
        <label>
          Tệp PDF, PNG, JPG hoặc WebP
          <input
            type="file"
            accept=".pdf,.png,.jpg,.jpeg,.webp"
            onChange={(e) => setFile(e.target.files?.[0])}
          />
        </label>
        {Boolean(drawing?.attachmentId) && !file && (
          <label className="actions">
            <input type="checkbox" checked={clear} onChange={(e) => setClear(e.target.checked)} />
            Gỡ tệp đính kèm
          </label>
        )}
      </Form>
    </Modal>
  );
}
export function DrawingDetail() {
  const { id } = useParams(),
    navigate = useNavigate();
  const [form, setForm] = useState<'edit' | 'revision' | null>(null);
  const main = useReadQuery({ url: '/drawings/' + id, tag: 'Drawings' });
  const versions = useReadQuery({ url: '/drawings/' + id + '/versions', tag: 'Drawings' });
  const summary = useReadQuery({ url: '/drawings/' + id + '/metrics', tag: 'Drawings' });
  const row = main.data?.data as Row | undefined;
  if (main.isLoading) return <Loading />;
  if (main.error || !row) return <ErrorState error={main.error} />;
  return (
    <>
      <Heading
        title={text(row.code) + ' · ' + text(row.name)}
        description={'Mã quản lý ' + text(row.managementCode) + ' · Phiên bản ' + text(row.version)}
        actions={
          <>
            <RouteButton to="/drawings">
              <ArrowLeft size={16} /> Danh mục bản vẽ
            </RouteButton>
            <RouteButton to={'/drawings/' + id + '/stages'} primary>
              <Workflow size={16} /> Chuỗi công đoạn
            </RouteButton>
            {Boolean(row.attachmentId) && (
              <Download url={'/drawings/' + id + '/attachment'} name="ban-ve">
                Tải tệp bản vẽ
              </Download>
            )}
            <PermissionGuard permission="EDIT_PROCESS">
              <button onClick={() => setForm('edit')}>
                <Pencil size={16} /> Sửa bản vẽ
              </button>
              <button onClick={() => setForm('revision')}>
                <Plus size={16} /> Tạo phiên bản mới
              </button>
            </PermissionGuard>
            <RoleGuardAction>
              <Action
                command={{ url: '/drawings/' + id, method: 'DELETE', invalidate: ['Drawings', 'Dashboard'] }}
                confirm="Lưu trữ bản vẽ này?"
                danger
                onSuccess={() => navigate('/drawings')}
              >
                Lưu trữ
              </Action>
            </RoleGuardAction>
          </>
        }
      />
      <Panel
        title={
          <>
            <FileText size={18} /> Thông tin bản vẽ
          </>
        }
        actions={<Status value={row.status} />}
      >
        <Definition
          row={{ ...row, status: labels[text(row.status)] ?? row.status }}
          fields={drawingFields.map((f) => [f.key, f.label])}
        />
      </Panel>
      <Panel title="Tổng hợp triển khai" tone="mint">
        {summary.isLoading ? (
          <Loading />
        ) : summary.error ? (
          <ErrorState error={summary.error} />
        ) : (
          <Definition row={(summary.data?.data ?? {}) as Row} fields={metrics} />
        )}
      </Panel>
      <Panel
        title={
          <>
            <FileStack size={18} /> Lịch sử phiên bản
          </>
        }
      >
        {versions.isLoading ? (
          <Loading />
        ) : versions.error ? (
          <ErrorState error={versions.error} />
        ) : (
          <Grid
            rows={(versions.data?.data ?? []) as Row[]}
            columns={[
              { key: 'version', title: 'Phiên bản' },
              { key: 'changeNote', title: 'Nội dung thay đổi' },
              { key: 'material', title: 'Vật liệu' },
              { key: 'updatedAt', title: 'Cập nhật', cell: (v) => timestamp(v.updatedAt) },
              {
                key: 'stages',
                title: 'Công đoạn',
                cell: (v) => <Link to={'/drawings/' + id + '/stages?version=' + v._id}>Xem chuỗi</Link>,
              },
            ]}
          />
        )}
      </Panel>
      {form && <DrawingForm drawing={row} revision={form === 'revision'} onClose={() => setForm(null)} />}
    </>
  );
}
function RoleGuardAction({ children }: { children: React.ReactNode }) {
  return (
    <PermissionGuard permission="MANAGE_USERS">
      <RoleGuard roles={['ADMIN']}>{children}</RoleGuard>
    </PermissionGuard>
  );
}
