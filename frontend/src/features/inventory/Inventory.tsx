import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Boxes, ChartNoAxesCombined, History, PackagePlus, TriangleAlert } from 'lucide-react';
import { PermissionGuard } from '../../shared/guards';
import { useUser } from '../../app/store';
import { useCommandMutation, useListQuery, useReadQuery, type Row } from '../../shared/api/api';
import { Form, type Field } from '../../shared/form';
import {
  Definition,
  ErrorState,
  Heading,
  ListTable,
  Loading,
  Modal,
  Panel,
  RouteButton,
  Status,
  labels,
  money,
  number,
  options,
  text,
  timestamp,
  type Column,
} from '../../shared/ui';
import { useToolCatalog } from '../tools/Tools';
import styles from './Inventory.module.css';
const types = ['IN', 'OUT', 'RETURN_USED', 'SCRAP'];
const amount = (key: string) => (r: Row) => money(r[key]);
const columns: Column[] = [
  {
    key: 'code',
    title: 'Mã dao',
    sortable: true,
    cell: (r) => (
      <Link to={'/tools/' + r._id} className="mono">
        {text(r.code)}
      </Link>
    ),
  },
  { key: 'name', title: 'Tên dao', sortable: true },
  { key: 'group', title: 'Nhóm', sortable: true },
  { key: 'brand', title: 'Hãng', sortable: true },
  { key: 'diameter', title: 'Ø D', sortable: true },
  { key: 'location', title: 'Vị trí', sortable: true },
  { key: 'stockNew', title: 'Tồn mới', sortable: true, cell: amount('stockNew') },
  { key: 'stockUsed', title: 'Tái sử dụng', sortable: true, cell: amount('stockUsed') },
  { key: 'stockInUse', title: 'Đang lắp', sortable: true, cell: amount('stockInUse') },
  {
    key: 'available',
    title: 'Khả dụng',
    sortable: true,
    cell: (r) => <span className={r.low ? 'status status-scrap' : 'mono'}>{money(r.available)}</span>,
  },
  { key: 'minStock', title: 'Tối thiểu' },
  { key: 'unitPrice', title: 'Đơn giá (VND)', sortable: true, cell: amount('unitPrice') },
  { key: 'stdLifePcs', title: 'Tuổi thọ (SP)' },
  { key: 'note', title: 'Ghi chú' },
];
const stockFields: Array<[string, string]> = [
  ['count', 'Số loại dao'],
  ['stockNew', 'Tổng dao mới'],
  ['stockUsed', 'Tổng tái sử dụng'],
  ['stockInUse', 'Đang lắp'],
  ['available', 'Khả dụng'],
  ['newValue', 'Giá trị tồn mới (VND)'],
  ['low', 'Tồn thấp'],
  ['zero', 'Hết dao'],
];
export function Inventory({ alerts = false }: { alerts?: boolean }) {
  const catalog = useToolCatalog();
  const user = useUser();
  const summary = useReadQuery({ url: '/inventory/summary', tag: 'Stock' }, { skip: alerts });
  const totals = (summary.data?.data ?? {}) as Row;
  const [movement, setMovement] = useState<string | null>(null);
  const actions = (
    <>
      <PermissionGuard permission="MANAGE_STOCK">
        <button className="primary" onClick={() => setMovement('')}>
          <PackagePlus size={17} />
          Giao dịch kho
        </button>
        <RouteButton to="/inventory/transactions">
          <History size={16} /> Nhật ký giao dịch
        </RouteButton>
        <RouteButton to="/inventory/price-history">
          <ChartNoAxesCombined size={16} /> Lịch sử giá
        </RouteButton>
      </PermissionGuard>
      <RouteButton to={alerts ? '/inventory' : '/inventory/alerts'}>
        {alerts ? (
          <>
            <ArrowLeft size={16} /> Quay lại kho
          </>
        ) : (
          <>
            <TriangleAlert size={16} /> Cảnh báo tồn
          </>
        )}
      </RouteButton>
    </>
  );
  return (
    <>
      <Heading
        title={alerts ? 'Cảnh báo tồn kho thấp' : 'Kho dao'}
        description={
          alerts
            ? 'Dao có tồn khả dụng bằng hoặc thấp hơn mức tối thiểu.'
            : 'Theo dõi dao mới, dao tái sử dụng và dao đang lắp trên máy.'
        }
        actions={actions}
      />
      {!alerts && (
        <Panel
          title={
            <>
              <Boxes size={18} /> Tổng hợp kho dao
            </>
          }
        >
          {summary.isLoading ? (
            <Loading />
          ) : summary.error ? (
            <ErrorState error={summary.error} />
          ) : (
            <dl className={styles.totals}>
              {stockFields.map(([key, label]) => (
                <div key={key} data-stock={key} data-alert={number(totals[key]) > 0 ? 'true' : undefined}>
                  <dt>{label}</dt>
                  <dd>{totals[key] == null ? '—' : money(totals[key])}</dd>
                </div>
              ))}
            </dl>
          )}
        </Panel>
      )}
      <ListTable
        url={alerts ? '/inventory/alerts' : '/inventory'}
        tag="Stock"
        title={alerts ? 'Danh sách dao cần bổ sung' : 'Danh sách tồn kho'}
        searchPlaceholder="Tìm mã dao, tên dao hoặc vị trí…"
        empty={alerts ? 'Không có dao nào cần bổ sung theo bộ lọc này' : 'Chưa có dao phù hợp với bộ lọc'}
        columns={[
          ...columns,
          {
            key: 'actions',
            title: 'Thao tác',
            cell: (r) => (
              <PermissionGuard permission="MANAGE_STOCK">
                <div className="actions">
                  <button onClick={() => setMovement(r._id)}>Giao dịch</button>
                  <Link to={'/inventory/price-history?toolId=' + r._id}>Lịch sử giá</Link>
                </div>
              </PermissionGuard>
            ),
          },
        ]}
        filters={[
          { key: 'group', label: 'Nhóm dao', options: options(Object.keys(catalog?.descriptions ?? {})) },
          { key: 'brand', label: 'Hãng' },
          { key: 'location', label: 'Vị trí' },
          { key: 'diameter', label: 'Ø D (mm)', type: 'number' },
          { key: 'machine', label: 'Loại máy', options: options(['PHAY', 'TIEN']) },
          ...(!alerts
            ? [
                {
                  key: 'alert',
                  label: 'Tình trạng',
                  options: [
                    { value: 'LOW', label: 'Tồn thấp' },
                    { value: 'ZERO', label: 'Hết dao' },
                    { value: 'OK', label: 'Đủ tồn' },
                  ],
                },
              ]
            : []),
        ]}
        exportUrl={user?.permissions.includes('MANAGE_STOCK') ? '/inventory/export' : undefined}
      />
      {movement !== null && <Movement selected={movement} onClose={() => setMovement(null)} />}
    </>
  );
}
function Movement({ selected, onClose }: { selected: string; onClose: () => void }) {
  const [q, setQuery] = useState(''),
    [toolId, setTool] = useState(selected),
    [type, setType] = useState('IN'),
    [draft, setDraft] = useState<Record<string, unknown> | null>(null),
    [key] = useState(() => crypto.randomUUID());
  const catalog = useListQuery({ url: '/inventory', tag: 'Stock', params: { q, limit: 50 } });
  const detail = useReadQuery({ url: '/inventory/' + toolId, tag: 'Stock' }, { skip: !toolId });
  const tool = detail.data?.data as Row | undefined;
  const [create, state] = useCommandMutation();
  const fields: Field[] = [
    { key: 'quantity', label: 'Số lượng', type: 'number', min: 1, required: true },
    ...(type === 'IN'
      ? [
          {
            key: 'unitPrice',
            label: 'Đơn giá nhập (VND)',
            type: 'number' as const,
            min: 0.01,
            required: true,
          },
        ]
      : []),
    { key: 'machine', label: 'Máy CNC' },
    { key: 'recipient', label: 'Người nhận / vận hành' },
    { key: 'note', label: 'Lý do / ghi chú', type: 'textarea' },
  ];
  const next = (data: Record<string, unknown>) => {
    const quantity = number(data.quantity),
      stockNew = number(tool?.stockNew),
      stockUsed = number(tool?.stockUsed),
      stockInUse = number(tool?.stockInUse);
    if (type === 'IN') return { stockNew: stockNew + quantity, stockUsed, stockInUse };
    if (type === 'OUT')
      return {
        stockNew: Math.max(0, stockNew - quantity),
        stockUsed: stockUsed - Math.max(0, quantity - stockNew),
        stockInUse: stockInUse + quantity,
      };
    if (type === 'RETURN_USED')
      return { stockNew, stockUsed: stockUsed + quantity, stockInUse: stockInUse - quantity };
    return {
      stockNew: stockNew - Math.max(0, quantity - stockInUse - stockUsed),
      stockUsed: Math.max(0, stockUsed - Math.max(0, quantity - stockInUse)),
      stockInUse: Math.max(0, stockInUse - quantity),
    };
  };
  const after = draft ? next(draft) : null,
    valid = after && Object.values(after).every((v) => v >= 0 && Number.isInteger(v));
  return (
    <Modal title={draft ? 'Xác nhận giao dịch kho' : 'Tạo giao dịch kho'} onClose={onClose}>
      {state.data ? (
        <div className="feedback success" role="status">
          Đã ghi giao dịch {text((state.data.data as Row).code)}
        </div>
      ) : draft && after ? (
        <>
          <p>
            <b>
              {labels[type]} · {text(tool?.code)} · {text(draft.quantity)} cây
            </b>
          </p>
          <section className={styles.stockGroup}>
            <h3>Tồn kho sau giao dịch</h3>
            <Definition
              row={after}
              fields={stockFields.filter(([k]) => ['stockNew', 'stockUsed', 'stockInUse'].includes(k))}
            />
          </section>
          {type === 'IN' && (
            <p>
              Đơn giá trước {money(tool?.unitPrice)} → {money(draft.unitPrice)} VND · Thành tiền{' '}
              {money(number(draft.quantity) * number(draft.unitPrice))} VND
            </p>
          )}
          {!valid && <div className="feedback failure">Số lượng vượt tồn phù hợp hoặc không nguyên.</div>}
          {state.error && <ErrorState error={state.error} />}
          <div className="actions form-footer">
            <button onClick={() => setDraft(null)}>Quay lại</button>
            <button
              className="primary"
              disabled={!valid || state.isLoading}
              onClick={() =>
                void create({
                  url: '/inventory/transactions',
                  body: { ...draft, type, toolId },
                  key,
                  invalidate: ['Stock', 'Dashboard', 'Sheets', 'Notifications'],
                })
              }
            >
              Xác nhận
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="form-grid">
            <label>
              Tìm dao
              <input value={q} onChange={(e) => setQuery(e.target.value)} />
            </label>
            <label>
              Mã dao
              <select value={toolId} onChange={(e) => setTool(e.target.value)}>
                <option value="">Chọn dao</option>
                {tool && !catalog.data?.data.some((r) => r._id === toolId) && (
                  <option value={toolId}>{text(tool.code)}</option>
                )}
                {catalog.data?.data
                  .filter((r) => r.status === 'ACTIVE')
                  .map((r) => (
                    <option value={r._id} key={r._id}>
                      {text(r.code)} · {text(r.name)}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Loại giao dịch
              <select value={type} onChange={(e) => setType(e.target.value)}>
                {options(types).map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {(catalog.error || detail.error) && <ErrorState error={catalog.error ?? detail.error} />}
          {detail.isFetching ? (
            <Loading />
          ) : (
            tool && (
              <>
                <section className={styles.stockGroup}>
                  <h3>Tồn kho hiện tại</h3>
                  <Definition
                    row={tool}
                    fields={stockFields.filter(([k]) =>
                      ['stockNew', 'stockUsed', 'stockInUse', 'available'].includes(k),
                    )}
                  />
                </section>
                {type === 'SCRAP' && (
                  <p className="feedback warning">
                    Sẽ trừ dao đang sử dụng trước, tiếp theo là dao tái sử dụng rồi dao mới.
                  </p>
                )}
                <Form
                  key={toolId + '-' + type}
                  fields={fields}
                  onSubmit={setDraft}
                  submit="Xem trước giao dịch"
                />
              </>
            )
          )}
        </>
      )}
    </Modal>
  );
}
const logColumns: Column[] = [
  { key: 'createdAt', title: 'Thời gian', sortable: true, cell: (r) => timestamp(r.createdAt) },
  { key: 'code', title: 'Mã giao dịch' },
  {
    key: 'toolCode',
    title: 'Mã dao',
    sortable: true,
    cell: (r) => <Link to={'/tools/' + text(r.tool)}>{text(r.toolCode)}</Link>,
  },
  { key: 'type', title: 'Loại', sortable: true, cell: (r) => <Status value={r.type} /> },
  { key: 'quantity', title: 'Số lượng', sortable: true },
  { key: 'oldPrice', title: 'Giá trước', cell: amount('oldPrice') },
  { key: 'unitPrice', title: 'Đơn giá', sortable: true, cell: amount('unitPrice') },
  {
    key: 'priceDelta',
    title: 'Chênh lệch',
    sortable: true,
    cell: (r) => (
      <span
        className={
          number(r.priceDelta) > 0
            ? 'status status-scrap'
            : number(r.priceDelta) < 0
              ? 'status status-approved'
              : ''
        }
      >
        {number(r.priceDelta) > 0 ? '+' : ''}
        {money(r.priceDelta)}
      </span>
    ),
  },
  { key: 'total', title: 'Thành tiền', sortable: true, cell: amount('total') },
  { key: 'machine', title: 'Máy' },
  { key: 'actorName', title: 'Người thực hiện' },
  { key: 'recipient', title: 'Người nhận' },
  { key: 'note', title: 'Ghi chú' },
];
export function Transactions({ price = false }: { price?: boolean }) {
  const [query, setQuery] = useSearchParams(),
    toolId = query.get('toolId') ?? '';
  const [q, setQ] = useState(''),
    [selected, setSelected] = useState<Row | null>(null);
  const tools = useListQuery({ url: '/tools', tag: 'Tools', params: { q, limit: 60 } }, { skip: !price });
  return (
    <>
      <Heading
        title={price ? 'Lịch sử giá nhập dao' : 'Nhật ký giao dịch kho'}
        actions={
          <RouteButton to="/inventory">
            <ArrowLeft size={16} /> Quay lại kho dao
          </RouteButton>
        }
      />
      {price && (
        <Panel title="Chọn mã dao" tone="mint">
          <div className="form-grid">
            <label>
              Tìm mã hoặc tên
              <input value={q} onChange={(e) => setQ(e.target.value)} />
            </label>
            <label>
              Mã dao
              <select
                value={toolId}
                onChange={(e) => setQuery(e.target.value ? { toolId: e.target.value } : {})}
              >
                <option value="">Tất cả</option>
                {toolId && !tools.data?.data.some((r) => r._id === toolId) && (
                  <option value={toolId}>Mã dao đã chọn</option>
                )}
                {tools.data?.data.map((r) => (
                  <option value={r._id} key={r._id}>
                    {text(r.code)} · {text(r.name)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {tools.error && <ErrorState error={tools.error} />}
        </Panel>
      )}
      <ListTable
        url={price && toolId ? '/inventory/' + toolId + '/price-history' : '/inventory/transactions'}
        tag="Stock"
        title={price ? 'Các lần nhập dao' : 'Danh sách giao dịch'}
        empty="Không có giao dịch phù hợp"
        fixed={price ? { type: 'IN' } : {}}
        columns={[
          ...logColumns,
          {
            key: 'details',
            title: 'Chi tiết',
            cell: (r) => <button onClick={() => setSelected(r)}>Xem tồn trước / sau</button>,
          },
        ]}
        filters={[
          { key: 'from', label: 'Từ ngày', type: 'date' },
          { key: 'to', label: 'Đến ngày', type: 'date' },
          ...(!price ? [{ key: 'type', label: 'Loại giao dịch', options: options(types) }] : []),
        ]}
        exportUrl={
          toolId ? '/inventory/transactions/export?toolId=' + toolId : '/inventory/transactions/export'
        }
      />
      {selected && (
        <Modal title={text(selected.code)} onClose={() => setSelected(null)}>
          <Definition
            row={{ ...selected, before: undefined, after: undefined }}
            fields={[
              ['toolCode', 'Mã dao'],
              ['quantity', 'Số lượng'],
              ['type', 'Loại'],
            ]}
          />
          {selected.legacy ? (
            <p>Giao dịch chuyển từ gói HTML cũ. Gói không có số dư trước và sau.</p>
          ) : (
            ['before', 'after'].map((key) => (
              <section key={key} className={styles.stockGroup}>
                <h3>{key === 'before' ? 'Tồn trước' : 'Tồn sau'}</h3>
                <Definition
                  row={(selected[key] ?? {}) as Row}
                  fields={stockFields.filter(([k]) => ['stockNew', 'stockUsed', 'stockInUse'].includes(k))}
                />
              </section>
            ))
          )}
        </Modal>
      )}
    </>
  );
}
