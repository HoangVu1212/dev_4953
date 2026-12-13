import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ClipboardList, ListChecks, Plus, Printer, Search, Wrench } from 'lucide-react';
import logo from '../../assets/nakano.svg';
import { useUser } from '../../app/store';
import { useCommandMutation, useListQuery, useReadQuery, type Row } from '../../shared/api/api';
import { useWorkspaceBranding } from '../../shared/api/workspaceBranding';
import { PermissionGuard } from '../../shared/guards';
import { Form, type Field } from '../../shared/form';
import {
  Action,
  Definition,
  Download,
  Empty,
  ErrorState,
  Grid,
  Heading,
  ListTable,
  Loading,
  Modal,
  Panel,
  RouteButton,
  Status,
  money,
  options,
  text,
  timestamp,
  type Column,
} from '../../shared/ui';
import { useToolCatalog } from '../tools/Tools';
import { SheetTable, writableRows, type ToolLine } from './SheetTable';
import styles from './Sheets.module.css';
type Sign = { name: string; date: string };
interface Revision extends Row {
  version: number;
  status: string;
  data: Record<string, unknown> & { rows: ToolLine[]; prepared: Sign };
  checked?: Sign;
  approved?: Sign;
}
interface Sheet extends Row {
  revision: Revision;
  stage: string;
  drawing: string;
  version: number;
  status: string;
  approvedRevision?: string;
}
const tags = ['Sheets', 'Stages', 'Drawings', 'Dashboard'] as const;
type WorkspaceBranding = Pick<ReturnType<typeof useWorkspaceBranding>, 'workspaceName' | 'contact'>;
const fields: Field[] = [
  { key: 'documentNo', label: 'Mã số tài liệu 資料No' },
  { key: 'effectiveDate', label: 'Ngày hiệu lực', type: 'date' },
  { key: 'pageNo', label: 'Số trang' },
  { key: 'drawingName', label: 'Tên chi tiết', required: true },
  { key: 'material', label: 'Mác vật liệu' },
  { key: 'blankSize', label: 'Kích thước phôi (mm)' },
  { key: 'iso', label: 'Nhóm vật liệu', options: options(['P', 'M', 'K', 'N', 'S', 'H']) },
  { key: 'pcsPerCycle', label: 'Chi tiết / chu kỳ', type: 'number', min: 1 },
  { key: 'batchQty', label: 'Số lượng lô (PCS)', type: 'number', min: 1 },
  { key: 'toolWearCost', label: 'Hao mòn dao / SP (VND)', type: 'number' },
  { key: 'machine', label: 'Máy gia công' },
  { key: 'program', label: 'Số chương trình NC' },
  { key: 'operation', label: 'Nguyên công' },
  { key: 'setupMinutes', label: 'Setup (phút)', type: 'number' },
  { key: 'cycleMinutes', label: 'Gia công / SP (phút)', type: 'number' },
  { key: 'deburrMinutes', label: 'Lấy bavia (phút)', type: 'number' },
  { key: 'dedicatedToolLocation', label: 'Vị trí dao riêng' },
  { key: 'fixtureNo', label: 'Số đồ gá' },
  { key: 'jawNo', label: 'Số má kẹp' },
  { key: 'nextOperation', label: 'Nguyên công kế tiếp' },
  { key: 'clampingNote', label: 'Chú ý gá kẹp', type: 'textarea' },
];
export function Sheets() {
  const user = useUser();
  return (
    <>
      <Heading
        title="Phiếu tác nghiệp"
        description="Lập tài liệu kỹ thuật, kiểm soát phiên bản và chuẩn bị dao cho vận hành."
        actions={
          <PermissionGuard permission="EDIT_PROCESS">
            <RouteButton to="/tool-sheets/create" primary>
              <Plus size={16} />
              Tạo phiếu
            </RouteButton>
          </PermissionGuard>
        }
      />
      <ListTable
        title="Danh sách phiếu"
        url="/tool-sheets"
        tag="Sheets"
        filters={[
          ...(user?.permissions.includes('EDIT_PROCESS')
            ? [{ key: 'status', label: 'Trạng thái', options: options(['DRAFT', 'CHECKED', 'APPROVED']) }]
            : []),
          { key: 'machine', label: 'Máy CNC' },
        ]}
        columns={[
          {
            key: 'drawingCode',
            title: 'Mã bản vẽ',
            sortable: true,
            cell: (r) => (
              <Link to={'/tool-sheets/' + r._id} className="mono">
                {text(r.drawingCode)}
              </Link>
            ),
          },
          { key: 'drawingName', title: 'Chi tiết', sortable: true },
          { key: 'documentNo', title: 'Mã tài liệu' },
          { key: 'program', title: 'Chương trình NC', sortable: true },
          { key: 'machine', title: 'Máy', sortable: true },
          { key: 'operation', title: 'Nguyên công' },
          { key: 'version', title: 'Rev', sortable: true },
          { key: 'status', title: 'Trạng thái', sortable: true, cell: (r) => <Status value={r.status} /> },
          { key: 'updatedAt', title: 'Cập nhật', sortable: true, cell: (r) => timestamp(r.updatedAt) },
        ]}
      />
    </>
  );
}
export function NewSheet() {
  const [query] = useSearchParams(),
    navigate = useNavigate();
  const [drawing, setDrawing] = useState(''),
    [stageId, setStage] = useState(query.get('stageId') ?? ''),
    [keyword, setKeyword] = useState('');
  const list = useListQuery({ url: '/drawings', tag: 'Drawings', params: { limit: 100, q: keyword } });
  const stage = useReadQuery({ url: '/stages/' + stageId, tag: 'Stages' }, { skip: !stageId });
  const selected = list.data?.data.find((d) => d._id === drawing);
  const version = text(selected?.currentVersion, '');
  const stages = useReadQuery(
    { url: '/drawing-versions/' + version + '/stages', tag: 'Stages' },
    { skip: !version },
  );
  const [create, state] = useCommandMutation();
  const record = stage.data?.data as Row | undefined;
  const drawingId = text(record?.drawing, '');
  const drawingData = useReadQuery({ url: '/drawings/' + drawingId, tag: 'Drawings' }, { skip: !drawingId });
  const linked = drawingData.data?.data as Row | undefined;
  return (
    <>
      <Heading
        title="Khởi tạo tài liệu tác nghiệp"
        description="Chọn bản vẽ và công đoạn để lấy thông tin gia công cho phiếu."
        actions={
          <RouteButton to="/tool-sheets">
            <ArrowLeft size={16} /> Danh sách phiếu
          </RouteButton>
        }
      />
      <Panel
        title={
          <>
            <ClipboardList size={18} /> Bản vẽ và công đoạn
          </>
        }
      >
        <div className="form-grid">
          <label>
            Tìm bản vẽ
            <input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Mã hoặc tên bản vẽ"
            />
          </label>
          <label>
            Bản vẽ
            <select
              value={drawing}
              onChange={(e) => {
                setDrawing(e.target.value);
                setStage('');
              }}
            >
              <option value="">Chọn bản vẽ</option>
              {list.data?.data.map((d) => (
                <option key={d._id} value={d._id}>
                  {text(d.code)} · {text(d.name)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Công đoạn
            <select value={stageId} disabled={!version} onChange={(e) => setStage(e.target.value)}>
              <option value="">Chọn công đoạn</option>
              {((stages.data?.data ?? []) as Row[])
                .filter((s) => ['GIA_CONG', 'GIA_CONG_TINH', 'XU_LY_DB'].includes(text(s.group)) && !s.sheet)
                .map((s) => (
                  <option key={s._id} value={s._id}>
                    {text(s.operation, '')} · {text(s.name)}
                  </option>
                ))}
            </select>
          </label>
        </div>
        {stage.isFetching ? (
          <Loading />
        ) : (
          record && (
            <Definition
              row={{
                ...record,
                drawingCode: linked?.code,
                drawingName: linked?.name,
                material: linked?.material,
                blankSize: linked?.blankSize,
              }}
              fields={[
                ['drawingCode', 'Mã bản vẽ'],
                ['drawingName', 'Tên chi tiết'],
                ['material', 'Vật liệu'],
                ['blankSize', 'Kích thước phôi'],
                ['name', 'Công đoạn'],
                ['machine', 'Máy'],
                ['program', 'Chương trình'],
                ['operation', 'Nguyên công'],
                ['setupMinutes', 'Setup (phút)'],
                ['cycleMinutes', 'Gia công (phút)'],
              ]}
            />
          )
        )}
        {(list.error || stage.error || stages.error || state.error) && (
          <ErrorState error={list.error ?? stage.error ?? stages.error ?? state.error} />
        )}
        <div className="actions form-footer">
          <button
            disabled={!record || state.isLoading}
            className="primary"
            onClick={async () => {
              const result = await create({ url: '/tool-sheets', body: { stageId }, invalidate: [...tags] });
              if (result.data) navigate('/tool-sheets/' + (result.data.data as Row)._id);
            }}
          >
            <Plus size={16} /> Khởi tạo phiếu
          </button>
        </div>
      </Panel>
    </>
  );
}
export function SheetPage({ print = false }: { print?: boolean }) {
  const { id } = useParams(),
    [query] = useSearchParams(),
    [revision, setRevision] = useState(false),
    navigate = useNavigate(),
    user = useUser();
  const explicit = query.get('revision');
  const request = useReadQuery({
    url: '/tool-sheets/' + id + (explicit ? '/revisions/' + explicit : ''),
    tag: 'Sheets',
  });
  const branding = useWorkspaceBranding();
  const sheet = request.data?.data as Sheet | undefined;
  const canEdit =
    !print && !explicit && sheet?.status === 'DRAFT' && user?.permissions.includes('EDIT_PROCESS');
  if (request.isLoading) return <Loading />;
  if (request.error || !sheet) return <ErrorState error={request.error} />;
  return (
    <>
      <div className="no-print">
        <Heading
          title={text(sheet.drawingCode) + ' · ' + text(sheet.program, 'Phiếu tác nghiệp')}
          description={
            text(sheet.revision.data.drawingName, 'Phiếu tác nghiệp') +
            ' · Rev ' +
            String(sheet.version).padStart(2, '0')
          }
          actions={
            <>
              <Status value={sheet.status} />
              {!print && (
                <>
                  <RouteButton
                    to={'/tool-sheets/' + id + '/print' + (explicit ? '?revision=' + explicit : '')}
                  >
                    <Printer size={16} />
                    Trang in
                  </RouteButton>
                  <Download url={'/tool-sheets/' + id + '/export'} name="tool-sheet.xlsx">
                    Xuất Excel
                  </Download>
                </>
              )}
              {print && (
                <>
                  <RouteButton to={'/drawings/' + sheet.drawing + '/stages'}>Công đoạn liên kết</RouteButton>
                  <RouteButton to={'/tool-sheets/' + id}>Quay lại phiếu</RouteButton>
                  <button className="primary" disabled={branding.isLoading} onClick={() => window.print()}>
                    <Printer size={16} />
                    In / Lưu PDF
                  </button>
                </>
              )}
            </>
          }
        />
      </div>
      {!print && (
        <nav className={'no-print ' + styles.sheetLinks} aria-label="Điều hướng phiếu tác nghiệp">
          <Link to="/tool-sheets">
            <ArrowLeft size={16} /> Danh sách phiếu
          </Link>
          <Link to={'/drawings/' + sheet.drawing + '/stages'}>Công đoạn liên kết</Link>
          <Link to={'/tool-sheets/' + id + '/operator-list'}>Danh sách lắp dao</Link>
          <Link to={'/tool-sheets/' + id + '/revisions'}>Lịch sử phiên bản</Link>
        </nav>
      )}
      {!print && !explicit && (
        <div className={'actions no-print ' + styles.sheetActions}>
          <PermissionGuard permission="APPROVE_PROCESS">
            {sheet.status === 'DRAFT' && (
              <Action
                command={{ url: '/tool-sheets/' + id + '/check', invalidate: [...tags] }}
                confirm="Ký xác nhận đã kiểm tra dữ liệu kỹ thuật?"
              >
                Ký kiểm tra
              </Action>
            )}
            {sheet.status === 'CHECKED' && (
              <>
                <Action
                  command={{ url: '/tool-sheets/' + id + '/approve', invalidate: [...tags] }}
                  confirm="Phê duyệt và phát hành Revision này?"
                >
                  Ký phê duyệt
                </Action>
                <Action
                  command={{ url: '/tool-sheets/' + id + '/reopen', invalidate: [...tags] }}
                  confirm="Mở lại bản nháp và hủy xác nhận kiểm tra?"
                >
                  Mở lại bản nháp
                </Action>
              </>
            )}
          </PermissionGuard>
          {sheet.status === 'APPROVED' && (
            <PermissionGuard permission="EDIT_PROCESS">
              <button className="primary" onClick={() => setRevision(true)}>
                Tạo Revision mới
              </button>
            </PermissionGuard>
          )}
          <PermissionGuard permission="MANAGE_USERS">
            <Action
              command={{ url: '/tool-sheets/' + id, method: 'DELETE', invalidate: [...tags] }}
              confirm="Lưu trữ phiếu và gỡ liên kết đang sử dụng ở công đoạn?"
              danger
              onSuccess={() => navigate('/tool-sheets')}
            >
              Lưu trữ phiếu
            </Action>
          </PermissionGuard>
        </div>
      )}
      <SheetDocument sheet={sheet} branding={branding} />
      {canEdit && <SheetEditor key={sheet.revision._id} sheet={sheet} />}
      {revision && <RevisionForm id={sheet._id} close={() => setRevision(false)} />}
    </>
  );
}
function DocumentBranding({ workspaceName, contact }: WorkspaceBranding) {
  return (
    <div className={styles.documentBranding}>
      <strong>{workspaceName || 'CÔNG TY TNHH NAKANO PRECISION – CHI NHÁNH QUẢNG NAM'}</strong>
      {contact && <small>Hỗ trợ · {contact}</small>}
    </div>
  );
}
function SheetDocument({ sheet, branding }: { sheet: Sheet; branding: WorkspaceBranding }) {
  const rev = sheet.revision,
    d = rev.data,
    rows = d.rows;
  const total = rows.reduce((v, row) => v + Number(row.unitPrice ?? 0), 0),
    dedicated = rows.filter((r) => !r.common).reduce((v, row) => v + Number(row.unitPrice ?? 0), 0);
  return (
    <article className={'sheet-doc ' + styles.document}>
      <div className={styles.title}>
        <img src={logo} alt="Nakano Precision" />
        <div>
          <DocumentBranding {...branding} />
          <h2>TÀI LIỆU TÁC NGHIỆP TỔ PHAY</h2>
          <strong>作業標準書 (MC)</strong>
        </div>
        <div className={styles.documentCode}>
          <b>{text(d.managementCode)}</b>
          <br />
          {text(d.documentNo)} · Rev {String(rev.version).padStart(2, '0')}
        </div>
      </div>
      <div className={styles.meta}>
        <Definition
          row={{ ...d, total: money(total), dedicated: money(dedicated), toolCount: rows.length }}
          fields={[
            ['drawingCode', 'Mã bản vẽ 品番'],
            ['drawingName', 'Tên chi tiết 品名'],
            ['customerName', 'Khách hàng'],
            ['material', 'Mác vật liệu'],
            ['pcsPerCycle', 'Chi tiết / chu kỳ'],
            ['blankSize', 'Kích thước phôi'],
            ['toolWearCost', 'Hao mòn dao'],
            ['total', 'Tổng giá trị dao'],
            ['dedicated', 'Giá trị dao riêng'],
            ['toolCount', 'Tổng dao'],
            ['program', 'Chương trình NC'],
            ['machine', 'Máy gia công'],
            ['operation', 'Nguyên công'],
            ['setupMinutes', 'Setup (phút)'],
            ['cycleMinutes', 'Gia công (phút)'],
            ['deburrMinutes', 'Lấy bavia (phút)'],
            ['dedicatedToolLocation', 'Vị trí dao riêng'],
            ['fixtureNo', 'Số đồ gá'],
            ['jawNo', 'Má kẹp'],
            ['nextOperation', 'Nguyên công tiếp'],
            ['effectiveDate', 'Ngày hiệu lực 発行日'],
            ['pageNo', 'Trang'],
          ]}
        />
      </div>
      <div className={styles.signs}>
        {(
          [
            ['Biên soạn 作成', d.prepared],
            ['Xác nhận 確認', rev.checked],
            ['Thông qua 承認', rev.approved],
          ] as const
        ).map(([label, signature]) => (
          <div key={label} className={styles.signature}>
            <b>{label}</b>
            <div>{signature?.name ?? '—'}</div>
            <small>{timestamp(signature?.date)}</small>
          </div>
        ))}
      </div>
      <div className={'no-print ' + styles.tableHeading}>
        <h3>
          <Wrench size={17} /> Thông số dao cụ
        </h3>
        <span>{rows.length} dòng dao</span>
      </div>
      <SheetTable rows={rows} />
      <div className={styles.note}>
        <b>CHÚ Ý GÁ KẸP</b>
        <p>{text(d.clampingNote)}</p>
      </div>
      {Boolean(rev.legacyNote) && (
        <div className={styles.note}>
          <b>GHI NHẬN TỪ HỆ THỐNG CŨ</b>
          <p>{text(rev.legacyNote)}</p>
        </div>
      )}
      {Boolean(rev.description) && (
        <div className={styles.note}>
          <b>KIỂM SOÁT THAY ĐỔI CHƯƠNG TRÌNH</b>
          <p>
            {text(rev.description)} · {text(rev.reason)}
          </p>
        </div>
      )}
    </article>
  );
}
function SheetEditor({ sheet }: { sheet: Sheet }) {
  const [rows, setRows] = useState<ToolLine[]>(sheet.revision.data.rows),
    [search, setSearch] = useState(''),
    [local, setLocal] = useState('');
  const [save, state] = useCommandMutation(),
    catalog = useToolCatalog();
  const toolList = useListQuery({ url: '/tools', tag: 'Tools', params: { q: search, limit: 100 } });
  const toolRows = toolList.data?.data ?? [];
  return (
    <Panel
      title={
        <>
          <ClipboardList size={18} /> Chỉnh sửa bản nháp
        </>
      }
    >
      <Form
        fields={fields}
        values={sheet.revision.data}
        busy={state.isLoading}
        error={state.error}
        submit="Lưu bản nháp"
        onSubmit={async (values) => {
          if (rows.some((r) => !r.toolId || !Number.isInteger(r.t) || Number(r.t) < 1)) {
            setLocal('Chọn mã dao và nhập số ổ T hợp lệ cho từng dòng');
            return;
          }
          setLocal('');
          const current = sheet.revision.data;
          const body = Object.fromEntries(
            Object.entries(values).map(([key, value]) => [
              key,
              value ??
                (typeof current[key] === 'string' && key !== 'effectiveDate' && key !== 'iso'
                  ? ''
                  : undefined),
            ]),
          );
          await save({
            url: '/tool-sheets/' + sheet._id,
            method: 'PATCH',
            body: { ...body, rows: writableRows(rows) },
            invalidate: [...tags],
          });
        }}
      >
        <div className={styles.editorTools}>
          <div className={styles.tableHeading}>
            <h3>
              <Wrench size={17} /> Thông số dao cụ
            </h3>
            <span>{rows.length}/200 dòng dao</span>
          </div>
          <div className={styles.editorToolbar}>
            <label>
              Tìm mã dao trong danh mục
              <span className={styles.toolSearch}>
                <Search size={16} aria-hidden="true" />
                <input value={search} placeholder="Nhập mã dao" onChange={(e) => setSearch(e.target.value)} />
              </span>
            </label>
            {rows.length > 0 && (
              <button type="button" onClick={() => setRows(rows.slice(0, -1))}>
                Xóa dòng cuối
              </button>
            )}
            <button
              type="button"
              className="primary"
              disabled={rows.length >= 200}
              onClick={() => setRows([...rows, { t: Math.max(0, ...rows.map((r) => r.t ?? 0)) + 1 }])}
            >
              <Plus size={16} /> Thêm dòng dao
            </button>
          </div>
        </div>
        {toolList.error && <ErrorState error={toolList.error} />}
        {!!local && (
          <div className="feedback failure" role="alert">
            {local}
          </div>
        )}
        <SheetTable
          rows={rows}
          tools={toolRows}
          groups={Object.keys(catalog?.descriptions ?? {})}
          onChange={setRows}
        />
        {state.isSuccess && (
          <div role="status" className="feedback success">
            Đã lưu phiếu và đồng bộ công đoạn.
          </div>
        )}
      </Form>
    </Panel>
  );
}
function RevisionForm({ id, close }: { id: string; close: () => void }) {
  const [command, state] = useCommandMutation();
  return (
    <Modal title="Tạo Revision mới" onClose={close}>
      <Form
        fields={[
          { key: 'description', label: 'Nội dung thay đổi', required: true },
          { key: 'reason', label: 'Lý do thay đổi', required: true },
          { key: 'effectiveDate', label: 'Ngày hiệu lực', type: 'date' },
        ]}
        onSubmit={async (body) => {
          const result = await command({
            url: '/tool-sheets/' + id + '/revisions',
            body,
            invalidate: [...tags],
          });
          if (result.data) close();
        }}
        error={state.error}
        busy={state.isLoading}
      />
    </Modal>
  );
}
export function Revisions() {
  const { id } = useParams(),
    [left, setLeft] = useState(''),
    [right, setRight] = useState('');
  const state = useReadQuery({ url: '/tool-sheets/' + id + '/revisions', tag: 'Sheets' });
  const rows = (state.data?.data ?? []) as Revision[];
  const a = rows.find((r) => r._id === left),
    b = rows.find((r) => r._id === right);
  const differences =
    a && b
      ? [...fields.map((f) => [f.key, f.label]), ['rows', 'Danh sách dao']].flatMap(([key, label]) => {
          const from = a.data[key],
            to = b.data[key];
          if (JSON.stringify(from) === JSON.stringify(to)) return [];
          if (key === 'rows') {
            const before = a.data.rows,
              after = b.data.rows;
            return Array.from({ length: Math.max(before.length, after.length) }, (_, i) => i)
              .filter((i) => JSON.stringify(before[i]) !== JSON.stringify(after[i]))
              .map((i) => ({ _id: 'row-' + i, label: 'Dòng dao ' + (i + 1), from: before[i], to: after[i] }));
          }
          return [{ _id: key, label, from, to }];
        })
      : [];
  return (
    <>
      <Heading
        title="Lịch sử phiên bản"
        description="Mở phiên bản đã lưu hoặc chọn hai phiên bản để so sánh."
        actions={
          <RouteButton to={'/tool-sheets/' + id}>
            <ArrowLeft size={16} /> Quay lại phiếu
          </RouteButton>
        }
      />
      {state.isLoading ? (
        <Loading />
      ) : state.error ? (
        <ErrorState error={state.error} />
      ) : (
        <>
          <Panel title="Bảng kiểm soát thay đổi">
            <Grid
              rows={rows}
              columns={[
                {
                  key: 'version',
                  title: 'Rev',
                  cell: (r) => (
                    <Link to={'/tool-sheets/' + id + '?revision=' + r._id}>{text(r.version)}</Link>
                  ),
                },
                { key: 'status', title: 'Trạng thái', cell: (r) => <Status value={r.status} /> },
                { key: 'createdAt', title: 'Ngày sửa đổi', cell: (r) => timestamp(r.createdAt) },
                { key: 'description', title: 'Nội dung' },
                { key: 'reason', title: 'Lý do' },
                { key: 'program', title: 'Chương trình', cell: (r) => text((r as Revision).data.program) },
                { key: 'author', title: 'Người sửa', cell: (r) => text((r as Revision).data.prepared.name) },
                { key: 'sign', title: 'Người xác nhận', cell: (r) => text((r as Revision).checked?.name) },
              ]}
            />
          </Panel>
          <Panel
            title={
              <>
                <ListChecks size={18} /> So sánh hai phiên bản
              </>
            }
          >
            <div className="form-grid">
              {[
                [left, setLeft, 'Phiên bản trước'],
                [right, setRight, 'Phiên bản sau'],
              ].map(([value, setter, label]) => (
                <label key={String(label)}>
                  {String(label)}
                  <select
                    value={String(value)}
                    onChange={(e) => (setter as (v: string) => void)(e.target.value)}
                  >
                    <option value="">Chọn Revision</option>
                    {rows.map((r) => (
                      <option key={r._id} value={r._id}>
                        Rev {r.version} · {r.status}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            {a && b ? (
              differences.length ? (
                <Grid
                  rows={differences}
                  columns={[
                    { key: 'label', title: 'Trường' },
                    { key: 'from', title: 'Trước' },
                    { key: 'to', title: 'Sau' },
                  ]}
                />
              ) : (
                <Empty>Không có thay đổi nội dung</Empty>
              )
            ) : (
              <p>Chọn hai Revision để xem thay đổi.</p>
            )}
          </Panel>
        </>
      )}
    </>
  );
}
interface OperatorResult {
  drawingCode: string;
  drawingName: string;
  program: string;
  machine: string;
  operation: string;
  version: number;
  duplicates: number[];
  rows: Row[];
}
export function OperatorList() {
  const { id } = useParams(),
    user = useUser(),
    [mode, setMode] = useState('one-per-row'),
    [recipient, setRecipient] = useState('');
  const [key, setKey] = useState(() => crypto.randomUUID()),
    [confirm, setConfirm] = useState(false);
  const [issue, state] = useCommandMutation();
  const req = useReadQuery({ url: '/tool-sheets/' + id + '/operator-list', tag: 'Sheets' });
  const branding = useWorkspaceBranding();
  const data = req.data?.data as OperatorResult | undefined;
  if (req.isLoading) return <Loading />;
  if (req.error || !data) return <ErrorState error={req.error} />;
  const rows: Row[] = data.rows.map((r, i) => ({ ...r, _id: String(i) }));
  const allowed = user?.permissions.includes('MANAGE_STOCK');
  const cols: Column[] = [
    ['slot', 'Ổ dao'],
    ['toolCode', 'Mã dao'],
    ['group', 'Nhóm'],
    ['diameter', 'Ø D'],
    ['brand', 'Hãng'],
    ['holder', 'Cán / Collet'],
    ['length', 'L (mm)'],
    ['h', 'H Offset'],
    ['d', 'D Offset'],
    ['dValue', 'Giá trị D'],
    ['location', 'Vị trí'],
    ['stockNew', 'Mới'],
    ['stockUsed', 'Tái SD'],
    ['required', 'Cần'],
    ['shortage', 'Thiếu'],
    ['missingLife', 'Tuổi thọ'],
    ['common', 'Dùng chung'],
  ].map(([key, title]) => ({
    key,
    title,
    ...(key === 'missingLife' && { cell: (r: Row) => (r.missingLife ? 'Chưa khai báo' : '—') }),
    ...(key === 'common' && { cell: (r: Row) => (r.common ? 'Dùng chung (O)' : 'Dao riêng') }),
  }));
  return (
    <>
      <div className="no-print">
        <Heading
          title="Bảng lắp dao cho vận hành"
          actions={
            <>
              <RouteButton to={'/tool-sheets/' + id}>
                <ArrowLeft size={16} /> Phiếu tác nghiệp
              </RouteButton>
              <button disabled={branding.isLoading} onClick={() => window.print()}>
                <Printer size={16} />
                In / Lưu PDF
              </button>
              <Download url={'/tool-sheets/' + id + '/operator-list/export'} name="list-lap-dao.csv">
                Xuất CSV
              </Download>
              {allowed && (
                <button
                  disabled={!rows.length || state.isLoading || !!data.duplicates.length}
                  className="primary"
                  onClick={() => setConfirm(true)}
                >
                  Xuất kho theo bộ
                </button>
              )}
            </>
          }
        />
      </div>
      <article className="sheet-doc operator-print">
        <Panel
          title={
            <>
              <ClipboardList size={17} /> DANH SÁCH LẮP DAO · {data.drawingCode}
            </>
          }
        >
          <div className={styles.operatorBranding}>
            <DocumentBranding {...branding} />
          </div>
          <Definition
            row={data as unknown as Row}
            fields={[
              ['drawingName', 'Chi tiết'],
              ['program', 'Chương trình'],
              ['machine', 'Máy'],
              ['operation', 'Nguyên công'],
              ['version', 'Revision'],
            ]}
          />
          {data.duplicates.length > 0 && (
            <div className="feedback failure" role="alert">
              Trùng ổ dao {data.duplicates.map((n) => 'T' + String(n).padStart(2, '0')).join(', ')}
            </div>
          )}
          <Grid rows={rows} columns={cols} />
        </Panel>
      </article>
      {state.error && <ErrorState error={state.error} />}
      {state.data && (
        <Panel title="Kết quả xuất kho" tone="mint">
          <Grid
            rows={((state.data.data as { rows: Row[] }).rows ?? []).map((r, i) => ({ ...r, _id: String(i) }))}
            columns={[
              { key: 'toolCode', title: 'Mã dao' },
              { key: 'requested', title: 'Yêu cầu' },
              { key: 'issued', title: 'Đã xuất' },
              { key: 'missing', title: 'Thiếu' },
              { key: 'code', title: 'Mã giao dịch' },
            ]}
          />
        </Panel>
      )}
      {confirm && (
        <Modal title="Xác nhận xuất kho theo bộ" onClose={() => setConfirm(false)}>
          <label>
            Chế độ xuất
            <select value={mode} onChange={(e) => setMode(e.target.value)}>
              <option value="one-per-row">Một cây cho mỗi dòng dao</option>
              <option value="required">Theo lượng cần chuẩn bị</option>
            </select>
          </label>
          <label>
            Người nhận
            <input value={recipient} onChange={(e) => setRecipient(e.target.value)} />
          </label>
          <Grid
            rows={rows.map((r) => ({ ...r, request: mode === 'required' ? r.required : 1 }))}
            columns={[
              { key: 'slot', title: 'Ổ T' },
              { key: 'toolCode', title: 'Mã dao' },
              { key: 'request', title: 'Số lượng yêu cầu' },
              { key: 'available', title: 'Khả dụng' },
            ]}
          />
          <div className="actions form-footer">
            <button onClick={() => setConfirm(false)}>Hủy</button>
            <button
              className="primary"
              disabled={state.isLoading}
              onClick={async () => {
                const result = await issue({
                  url: '/tool-sheets/' + id + '/batch-issue',
                  body: { mode, recipient },
                  key,
                  invalidate: ['Stock', 'Dashboard', 'Sheets', 'Notifications'],
                });
                if (result.data) {
                  setKey(crypto.randomUUID());
                  setConfirm(false);
                }
              }}
            >
              Xác nhận xuất
            </button>
          </div>
          {state.error && <ErrorState error={state.error} />}
        </Modal>
      )}
    </>
  );
}
