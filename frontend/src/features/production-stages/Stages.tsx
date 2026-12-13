import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowDown, ArrowLeft, ArrowUp, ListOrdered, Plus, Workflow } from 'lucide-react';
import { useCommandMutation, useReadQuery, type Row } from '../../shared/api/api';
import { PermissionGuard } from '../../shared/guards';
import { useUser } from '../../app/store';
import { Form, type Field } from '../../shared/form';
import {
  Action,
  Empty,
  ErrorState,
  Grid,
  Heading,
  Loading,
  Modal,
  Panel,
  RouteButton,
  Status,
  options,
  text,
} from '../../shared/ui';
import styles from './Stages.module.css';
const status = options(['PENDING', 'IN_PROGRESS', 'DONE', 'SKIPPED']);
const machiningGroups = ['GIA_CONG', 'GIA_CONG_TINH', 'XU_LY_DB'];
const tags = ['Stages', 'Drawings', 'Sheets', 'Dashboard'] as const;
export function Stages() {
  const { id } = useParams(),
    [search, setSearch] = useSearchParams(),
    navigate = useNavigate(),
    user = useUser();
  const [editing, setEdit] = useState<Row | 'new' | null>(null);
  const drawing = useReadQuery({ url: '/drawings/' + id, tag: 'Drawings' }),
    versions = useReadQuery({ url: '/drawings/' + id + '/versions', tag: 'Drawings' });
  const row = drawing.data?.data as Row | undefined;
  const current = text(row?.currentVersion, '');
  const version = search.get('version') ?? current;
  const stages = useReadQuery(
    { url: '/drawing-versions/' + version + '/stages', tag: 'Stages' },
    { skip: !version },
  );
  const { data } = useReadQuery({ url: '/stages/catalog', tag: 'Stages' });
  const catalog = data?.data as { groups: Record<string, string>; operations: string[] } | undefined;
  const [command, { error, isLoading }] = useCommandMutation();
  const [requested, setRequested] = useState('');
  const linked = useReadQuery(
    { url: '/stages/' + requested + '/tool-sheet', tag: 'Sheets' },
    { skip: !requested },
  );
  const list = (stages.data?.data ?? []) as Row[];
  const planned = list.filter((stage) => stage.status !== 'SKIPPED');
  const completed = planned.filter((stage) => stage.status === 'DONE').length;
  const cycleMinutes = planned.reduce((total, stage) => total + Number(stage.cycleMinutes ?? 0), 0);
  const canEdit = version === current && user?.permissions.includes('EDIT_PROCESS');
  const move = (row: Row, offset: number) => {
    const order = list.map((r) => r._id),
      index = order.indexOf(row._id);
    [order[index], order[index + offset]] = [order[index + offset], order[index]];
    void command({
      url: '/drawing-versions/' + version + '/stages/reorder',
      method: 'PATCH',
      body: { order },
      invalidate: [...tags],
    });
  };
  const groups = Object.entries(catalog?.groups ?? {}).map(([value, label]) => ({ value, label }));
  const fields: Field[] = [
    { key: 'group', label: 'Nhóm công đoạn', required: true, options: groups },
    { key: 'name', label: 'Tên / phân loại chi tiết', required: true },
    { key: 'operation', label: 'Ký hiệu nguyên công' },
    { key: 'machine', label: 'Máy gia công' },
    { key: 'vendor', label: 'Đơn vị thực hiện' },
    { key: 'program', label: 'Chương trình NC' },
    { key: 'setupMinutes', label: 'Setting (phút)', type: 'number' },
    { key: 'cycleMinutes', label: 'Gia công (phút)', type: 'number' },
    { key: 'clampMinutes', label: 'Gá đặt (phút)', type: 'number' },
    { key: 'fixtureCost', label: 'Chi phí đồ gá (VND)', type: 'number' },
    { key: 'status', label: 'Trạng thái', options: status },
    { key: 'note', label: 'Ghi chú kỹ thuật', type: 'textarea' },
    { key: 'inspection', label: 'Tiêu chuẩn kiểm tra', type: 'textarea' },
  ];
  if (drawing.isLoading) return <Loading />;
  if (drawing.error || !row) return <ErrorState error={drawing.error} />;
  return (
    <>
      <Heading
        title="Chuỗi công đoạn sản xuất"
        description={text(row.code) + ' · ' + text(row.name)}
        actions={
          <RouteButton to={'/drawings/' + id}>
            <ArrowLeft size={16} />
            Chi tiết bản vẽ
          </RouteButton>
        }
      />
      <Panel
        title={
          <>
            <Workflow size={18} /> Sơ đồ công đoạn
          </>
        }
        actions={
          canEdit && (
            <>
              {!list.length && !stages.isLoading && (
                <Action
                  command={{
                    url: '/drawing-versions/' + version + '/stages/defaults',
                    invalidate: [...tags],
                  }}
                  confirm="Tạo 7 công đoạn mặc định?"
                >
                  Khởi tạo mặc định
                </Action>
              )}
              <button className="primary" onClick={() => setEdit('new')}>
                <Plus size={16} />
                Thêm công đoạn
              </button>
            </>
          )
        }
      >
        <div className={styles.summary}>
          <label className={styles.version}>
            Phiên bản bản vẽ
            <select
              value={version}
              onChange={(e) => setSearch(e.target.value === current ? {} : { version: e.target.value })}
            >
              {((versions.data?.data ?? []) as Row[]).map((v) => (
                <option key={v._id} value={v._id}>
                  Phiên bản {text(v.version)}
                  {v._id === current ? ' · Hiện hành' : ''}
                </option>
              ))}
            </select>
          </label>
          {Boolean(list.length) && (
            <div className={styles.progress}>
              <div>
                <strong>
                  {completed} / {planned.length} công đoạn hoàn thành
                </strong>
                <span>Gia công {cycleMinutes.toLocaleString('vi-VN')} phút</span>
              </div>
              <progress
                value={completed}
                max={Math.max(1, planned.length)}
                aria-label="Tiến độ hoàn thành công đoạn"
              />
            </div>
          )}
        </div>
        {stages.error ? (
          <ErrorState error={stages.error} />
        ) : stages.isFetching ? (
          <Loading />
        ) : list.length ? (
          <ol className={styles.pipeline} tabIndex={0} aria-label="Thứ tự công đoạn">
            {list.map((s) => (
              <li className={styles.stage} data-status={text(s.status)} key={s._id}>
                <div className={styles.stageMeta}>
                  <span className={styles.position}>{text(s.position)}</span>
                  <small>{text(s.operation, text(s.group))}</small>
                </div>
                <strong>{text(s.name)}</strong>
                <div>
                  <Status value={s.status} />
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <Empty>Phiên bản này chưa có công đoạn</Empty>
        )}
      </Panel>
      <Panel
        title={
          <>
            <ListOrdered size={18} /> Danh sách công đoạn
          </>
        }
      >
        {error && <ErrorState error={error} />}
        <Grid
          rows={list}
          columns={[
            { key: 'position', title: 'Thứ tự' },
            { key: 'name', title: 'Công đoạn' },
            { key: 'operation', title: 'Nguyên công' },
            { key: 'machine', title: 'Máy' },
            { key: 'vendor', title: 'Đơn vị' },
            { key: 'program', title: 'NC' },
            { key: 'setupMinutes', title: 'Setting (phút)' },
            { key: 'cycleMinutes', title: 'Gia công (phút)' },
            { key: 'clampMinutes', title: 'Gá đặt (phút)' },
            {
              key: 'status',
              title: 'Trạng thái',
              cell: (s) =>
                canEdit ? (
                  <select
                    className={styles.stageSelect}
                    aria-label={'Trạng thái ' + text(s.name)}
                    value={text(s.status)}
                    disabled={isLoading}
                    onChange={(e) =>
                      void command({
                        url: '/stages/' + s._id + '/status',
                        method: 'PATCH',
                        body: { status: e.target.value },
                        invalidate: [...tags],
                      })
                    }
                  >
                    {status.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <Status value={s.status} />
                ),
            },
            {
              key: 'sheet',
              title: 'Phiếu tác nghiệp',
              cell: (s) => (
                <>
                  {s.sheet ? (
                    <button onClick={() => setRequested(s._id)}>Mở phiếu</button>
                  ) : canEdit && machiningGroups.includes(text(s.group)) ? (
                    <Link to={'/tool-sheets/create?stageId=' + s._id}>Lập phiếu</Link>
                  ) : null}
                </>
              ),
            },
            ...(canEdit
              ? [
                  {
                    key: 'actions',
                    title: 'Thao tác',
                    cell: (s: Row) => (
                      <div className="actions">
                        <button
                          aria-label="Đưa lên"
                          disabled={list.indexOf(s) === 0 || isLoading}
                          onClick={() => move(s, -1)}
                        >
                          <ArrowUp size={15} />
                        </button>
                        <button
                          aria-label="Đưa xuống"
                          disabled={list.indexOf(s) === list.length - 1 || isLoading}
                          onClick={() => move(s, 1)}
                        >
                          <ArrowDown size={15} />
                        </button>
                        <button onClick={() => setEdit(s)}>Sửa</button>
                        <Action
                          command={{ url: '/stages/' + s._id, method: 'DELETE', invalidate: [...tags] }}
                          confirm="Lưu trữ công đoạn đã chọn?"
                          danger
                        >
                          Lưu trữ
                        </Action>
                      </div>
                    ),
                  },
                ]
              : []),
          ]}
        />
      </Panel>
      {requested && (
        <Modal title="Phiếu tác nghiệp liên kết" onClose={() => setRequested('')}>
          {linked.isFetching ? (
            <Loading />
          ) : linked.error ? (
            <ErrorState error={linked.error} />
          ) : (
            <button onClick={() => navigate('/tool-sheets/' + (linked.data?.data as Row)?._id)}>
              Mở chi tiết phiếu
            </button>
          )}
        </Modal>
      )}
      {editing && (
        <PermissionGuard permission="EDIT_PROCESS">
          <Modal title={editing === 'new' ? 'Thêm công đoạn' : 'Sửa công đoạn'} onClose={() => setEdit(null)}>
            {catalog && <p>Phân loại tham chiếu: {catalog.operations.join(', ')}.</p>}
            <Form
              values={editing === 'new' ? { status: 'PENDING' } : editing}
              fields={fields}
              busy={isLoading}
              error={error}
              onSubmit={async (body) => {
                const result = await command({
                  url:
                    editing === 'new' ? '/drawing-versions/' + version + '/stages' : '/stages/' + editing._id,
                  method: editing === 'new' ? 'POST' : 'PATCH',
                  body,
                  invalidate: [...tags],
                });
                if (result.data) setEdit(null);
              }}
            />
          </Modal>
        </PermissionGuard>
      )}
    </>
  );
}
