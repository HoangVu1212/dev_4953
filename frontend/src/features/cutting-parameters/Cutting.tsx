import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calculator, Gauge, Plus, Search, SlidersHorizontal } from 'lucide-react';
import { useCommandMutation, useListQuery, type Row } from '../../shared/api/api';
import { PermissionGuard } from '../../shared/guards';
import { Form, type Field } from '../../shared/form';
import {
  Action,
  Empty,
  ErrorState,
  Heading,
  ListTable,
  Loading,
  Modal,
  Panel,
  options,
  text,
  type Column,
} from '../../shared/ui';
import styles from './Cutting.module.css';
const isoLabels = ['P', 'M', 'K', 'N', 'S', 'H'].map((value, i) => ({
  value,
  label:
    'ISO ' +
    value +
    ' · ' +
    ['Thép', 'Inox', 'Gang', 'Kim loại màu', 'Hợp kim chịu nhiệt', 'Vật liệu cứng'][i],
}));
const display = [
  ['vc', 'Tốc độ cắt', 'Vc', 'm/phút'],
  ['rpm', 'Tốc độ trục chính', 'S', 'vòng/phút'],
  ['feed', 'Tốc độ chạy dao', 'F', 'mm/phút'],
  ['fz', 'Lượng chạy dao mỗi răng', 'Fz', 'mm/răng'],
  ['fn', 'Lượng chạy dao mỗi vòng', 'Fn', 'mm/vòng'],
  ['mrr', 'Năng suất bóc vật liệu', 'Q', 'cm³/phút'],
];
type Values = Record<string, unknown>;
const initial = { machine: 'PHAY', speedMode: 'VC', feedMode: 'FZ', override: 100, ap: 0, ae: 0 };
function Result({ body }: { body: Values }) {
  const [calculate, { data, error, isLoading }] = useCommandMutation();
  useEffect(() => {
    if (!Number(body.diameter) || body.speed == null || body.feed == null) return;
    const timer = setTimeout(() => {
      void calculate({ url: '/cutting-parameters/calculate', body });
    }, 260);
    return () => clearTimeout(timer);
  }, [calculate, body]);
  if (error) return <ErrorState error={error} />;
  if (isLoading) return <Loading />;
  if (!data) return <Empty>Nhập đường kính, tốc độ và lượng chạy dao để xem kết quả quy đổi.</Empty>;
  const calculated = data.data as Values;
  return (
    <dl className={styles.results} aria-live="polite">
      {display
        .filter(([key]) => calculated[key] !== null)
        .map(([key, label, symbol, unit]) => (
          <div key={key}>
            <dt>
              {label} <span className="mono">{symbol}</span>
            </dt>
            <dd>
              <strong>{text(calculated[key])}</strong>
              <small>{unit}</small>
            </dd>
          </div>
        ))}
    </dl>
  );
}
const methodFields = (machine: unknown): Field[] => [
  {
    key: 'speedMode',
    label: 'Đơn vị tốc độ',
    options: [
      { value: 'VC', label: 'Vc (m/phút)' },
      { value: 'RPM', label: 'S (RPM)' },
    ],
    required: true,
  },
  { key: 'speed', label: 'Tốc độ nhập', type: 'number', required: true },
  {
    key: 'feedMode',
    label: 'Đơn vị chạy dao',
    options: [
      machine === 'TIEN' ? { value: 'FN', label: 'Fn (mm/vòng)' } : { value: 'FZ', label: 'Fz (mm/răng)' },
      { value: 'FEED', label: 'F (mm/phút)' },
    ],
    required: true,
  },
  { key: 'feed', label: 'Lượng chạy dao nhập', type: 'number', required: true },
  { key: 'ap', label: 'Ap (mm)', type: 'number' },
  { key: 'ae', label: 'Ae (mm)', type: 'number' },
];
export function Cutting() {
  const [draft, setDraft] = useState<Values>(initial),
    [toolId, setTool] = useState('');
  const [modeId, setMode] = useState('');
  const [q, setQ] = useState('');
  const { data } = useListQuery({ url: '/tools', tag: 'Tools', params: { q, limit: 30 } });
  const tool = data?.data.find((row) => row._id === toolId);
  const { data: modeList } = useListQuery(
    { url: '/tools/' + toolId + '/cutting-parameters', tag: 'Modes', params: { limit: 100 } },
    { skip: !toolId },
  );
  const mode = modeList?.data.find((row) => row._id === modeId);
  const defaults: Values = {
    ...initial,
    ...(tool && {
      machine: tool.machine,
      diameter: tool.diameter,
      flutes: tool.flutes,
      feedMode: tool.machine === 'TIEN' ? 'FN' : 'FZ',
    }),
    ...(mode && Object.fromEntries(methodFields(tool?.machine).map((f) => [f.key, mode[f.key]]))),
  };
  const actual = Object.keys(draft).length > 3 ? draft : defaults;
  return (
    <>
      <Heading
        title="Tra cứu chế độ cắt CNC"
        description="Tra cứu dữ liệu kỹ thuật đã lưu và quy đổi thông số phay hoặc tiện."
      />
      <div className="split">
        <div className={styles.inputs}>
          <Panel
            title={
              <>
                <Search size={18} /> Chọn dao và chế độ đã lưu
              </>
            }
          >
            <div className={styles.lookup}>
              <label>
                Tìm theo mã, tên, hãng, loại dao hoặc công dụng
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Mã dao, hãng, nhóm…" />
              </label>
              <div className="form-grid">
                <label>
                  Mã dao
                  <select
                    value={toolId}
                    onChange={(e) => {
                      setTool(e.target.value);
                      setMode('');
                      setDraft({});
                    }}
                  >
                    <option value="">Tính thủ công</option>
                    {data?.data.map((row) => (
                      <option value={row._id} key={row._id}>
                        {text(row.code)} · {text(row.name)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Chế độ đã lưu
                  <select
                    value={modeId}
                    disabled={!toolId}
                    onChange={(e) => {
                      setMode(e.target.value);
                      setDraft({});
                    }}
                  >
                    <option value="">Chọn chế độ</option>
                    {modeList?.data.map((row) => (
                      <option key={row._id} value={row._id}>
                        ISO {text(row.iso)} · {text(row.strategy)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {(tool || mode) && (
                <div className={styles.source}>
                  {tool && <Link to={'/tools/' + tool._id}>Mở thông tin dao {text(tool.code)}</Link>}
                  {mode && (
                    <p>
                      Nguồn {text(mode.source, 'chưa khai báo')}
                      {mode.note ? ' · ' + text(mode.note) : ''}
                    </p>
                  )}
                </div>
              )}
            </div>
          </Panel>
          <Panel
            title={
              <>
                <SlidersHorizontal size={18} /> Thông số đầu vào
              </>
            }
          >
            <Form
              key={toolId + '-' + modeId}
              values={defaults}
              onChange={setDraft}
              onSubmit={setDraft}
              submit="Tính chế độ cắt"
              fields={[
                {
                  key: 'machine',
                  label: 'Kiểu gia công',
                  required: true,
                  options: options(['PHAY', 'TIEN']),
                },
                { key: 'diameter', label: 'D (mm)', type: 'number', min: 0.001, required: true },
                { key: 'flutes', label: 'Me cắt Z', type: 'number', min: 1, max: 200 },
                {
                  key: 'override',
                  label: 'Hiệu chỉnh (%)',
                  type: 'number',
                  min: 10,
                  max: 150,
                  required: true,
                },
                ...methodFields(actual.machine),
              ]}
            />
          </Panel>
        </div>
        <Panel
          title={
            <>
              <Gauge size={18} /> Kết quả quy đổi
            </>
          }
        >
          <Result body={actual} />
        </Panel>
      </div>
      <ModeList />
    </>
  );
}
export function ModeList({ tool }: { tool?: Row }) {
  const [editing, setEdit] = useState<Row | 'new' | null>(null);
  const [save, { isLoading, error }] = useCommandMutation();
  const columns: Column[] = [
    {
      key: 'iso',
      title: 'ISO',
      sortable: true,
      cell: (r) => (
        <span className={'status ' + styles.iso} data-iso={text(r.iso)}>
          ISO {text(r.iso)}
        </span>
      ),
    },
    { key: 'strategy', title: 'Chiến lược', sortable: true },
    {
      key: 'speed',
      title: 'Tốc độ',
      cell: (r) => text(r.speed) + ' ' + (r.speedMode === 'RPM' ? 'RPM' : 'm/phút'),
    },
    {
      key: 'feed',
      title: 'Chạy dao',
      cell: (r) =>
        text(r.feed) +
        ' ' +
        (r.feedMode === 'FEED' ? 'mm/phút' : r.feedMode === 'FN' ? 'mm/vòng' : 'mm/răng'),
    },
    { key: 'ap', title: 'Ap (mm)' },
    { key: 'ae', title: 'Ae (mm)' },
    { key: 'source', title: 'Nguồn kỹ thuật' },
    {
      key: 'action',
      title: 'Thao tác',
      cell: (r) =>
        tool ? (
          <PermissionGuard permission="EDIT_TOOLS">
            <div className="actions">
              <button onClick={() => setEdit(r)}>Sửa</button>
              <Action
                command={{
                  url: '/cutting-parameters/' + r._id,
                  method: 'DELETE',
                  invalidate: ['Modes', 'Tools'],
                }}
                confirm="Lưu trữ chế độ cắt này?"
                danger
              >
                Lưu trữ
              </Action>
            </div>
          </PermissionGuard>
        ) : (
          <Link to={'/tools/' + text(r.tool)}>Mở dao</Link>
        ),
    },
  ];
  return (
    <>
      <ListTable
        title={
          <>
            <Calculator size={18} />
            {tool ? 'Chế độ cắt theo vật liệu' : 'Chế độ cắt đã lưu'}
          </>
        }
        actions={
          tool && (
            <PermissionGuard permission="EDIT_TOOLS">
              <button className="primary" onClick={() => setEdit('new')}>
                <Plus size={16} />
                Thêm chế độ
              </button>
            </PermissionGuard>
          )
        }
        url={tool ? '/tools/' + tool._id + '/cutting-parameters' : '/cutting-parameters'}
        tag="Modes"
        empty="Chưa có chế độ cắt phù hợp"
        searchPlaceholder="Tìm theo chiến lược gia công…"
        columns={columns}
        filters={[{ key: 'iso', label: 'Nhóm ISO', options: isoLabels }]}
      />
      {editing && tool && (
        <Modal title={editing === 'new' ? 'Thêm chế độ cắt' : 'Sửa chế độ cắt'} onClose={() => setEdit(null)}>
          <Form
            values={
              editing === 'new'
                ? { speedMode: 'VC', feedMode: tool.machine === 'TIEN' ? 'FN' : 'FZ', ap: 0, ae: 0 }
                : editing
            }
            fields={[
              { key: 'iso', label: 'Nhóm ISO', options: isoLabels, required: true },
              { key: 'strategy', label: 'Chiến lược gia công', required: true },
              ...methodFields(tool.machine),
              { key: 'source', label: 'Nguồn thông số' },
              { key: 'note', label: 'Ghi chú', type: 'textarea' },
            ]}
            onSubmit={async (body) => {
              const result = await save({
                url:
                  editing === 'new'
                    ? '/tools/' + tool._id + '/cutting-parameters'
                    : '/cutting-parameters/' + editing._id,
                method: editing === 'new' ? 'POST' : 'PATCH',
                body,
                invalidate: ['Modes', 'Tools'],
              });
              if (result.data) setEdit(null);
            }}
            busy={isLoading}
            error={error}
          />
        </Modal>
      )}
    </>
  );
}
