import { createElement, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calculator, Download, Plus } from 'lucide-react';
import { useCommandMutation, type Row } from '../../shared/api/api';
import { PermissionGuard } from '../../shared/guards';
import { Form, type Field } from '../../shared/form';
import { Action, Heading, ListTable, Modal, text, type Column } from '../../shared/ui';
import styles from './Cutting.module.css';
import './calculator-element';
const isoLabels = ['P', 'M', 'K', 'N', 'S', 'H'].map((value, i) => ({
  value,
  label:
    'ISO ' +
    value +
    ' · ' +
    ['Thép', 'Inox', 'Gang', 'Kim loại màu', 'Hợp kim chịu nhiệt', 'Vật liệu cứng'][i],
}));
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
  return (
    <>
      <Heading
        title="MÁY TÍNH TỐC ĐỘ CẮT CNC"
        actions={
          <a className="button" href={import.meta.env.BASE_URL + 'may-tinh-toc-do-cat-cnc.html'} download>
            <Download size={16} aria-hidden="true" /> Tải file HTML
          </a>
        }
      />
      {createElement('cnc-cutting-calculator')}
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
