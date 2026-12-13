import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, FileSpreadsheet, Image, Pencil, Plus, Ruler, Wrench } from 'lucide-react';
import { useUser } from '../../app/store';
import { useCommandMutation, useDownloadMutation, useReadQuery, type Row } from '../../shared/api/api';
import { PermissionGuard } from '../../shared/guards';
import {
  Action,
  Definition,
  Download,
  ErrorState,
  Heading,
  ListTable,
  Loading,
  Panel,
  RouteButton,
  Status,
  money,
  options,
  text,
  type Column,
} from '../../shared/ui';
import { Form, type Field } from '../../shared/form';
import { Geometry } from './Geometry';
import { ModeList } from '../cutting-parameters/Cutting';
import styles from './Tools.module.css';
type Catalog = {
  groups: Record<string, string[]>;
  descriptions: Record<string, string>;
  isoLabels: Record<string, string>;
};
export const useToolCatalog = () => {
  const { data } = useReadQuery({ url: '/tools/catalog', tag: 'Tools' });
  return data?.data as Catalog | undefined;
};
const basicFields: Field[] = [
  { key: 'code', label: 'Mã dao', required: true },
  { key: 'name', label: 'Tên dao', required: true },
  { key: 'brand', label: 'Hãng dao' },
  { key: 'machine', label: 'Loại máy', options: options(['PHAY', 'TIEN']), required: true },
  { key: 'group', label: 'Nhóm dao', required: true },
  { key: 'usage', label: 'Công dụng' },
  { key: 'diameter', label: 'Đường kính D (mm)', type: 'number', min: 0.001, required: true },
  { key: 'flutes', label: 'Số me cắt Z', type: 'number', min: 1, max: 200, required: true },
  { key: 'length', label: 'Chiều dài L (mm)', type: 'number' },
  { key: 'cutLength', label: 'Chiều dài lưỡi (mm)', type: 'number' },
  { key: 'shank', label: 'Đường kính cán (mm)', type: 'number' },
  { key: 'material', label: 'Vật liệu thân', options: options(['Carbide', 'HSS', 'PCD', 'CBN']) },
  { key: 'corner', label: 'Góc me cắt' },
  { key: 'radius', label: 'Bán kính góc R (mm)', type: 'number' },
  { key: 'coating', label: 'Lớp phủ' },
  { key: 'holder', label: 'Holder / Collet' },
  { key: 'minStock', label: 'Mức tồn tối thiểu', type: 'number' },
  { key: 'location', label: 'Vị trí kho' },
  { key: 'unitPrice', label: 'Đơn giá (VND)', type: 'number' },
  { key: 'stdLifePcs', label: 'Tuổi thọ (SP)', type: 'number', min: 1 },
  { key: 'unit', label: 'Đơn vị tính' },
  { key: 'status', label: 'Trạng thái', options: options(['ACTIVE', 'INACTIVE']) },
  { key: 'note', label: 'Ghi chú', type: 'textarea' },
];
const columns: Column[] = [
  {
    key: 'code',
    title: 'Mã dao',
    sortable: true,
    cell: (r) => (
      <Link className="mono" to={'/tools/' + r._id}>
        {text(r.code)}
      </Link>
    ),
  },
  { key: 'name', title: 'Tên dao', sortable: true },
  { key: 'brand', title: 'Hãng', sortable: true },
  { key: 'group', title: 'Nhóm', sortable: true },
  { key: 'machine', title: 'Loại máy', sortable: true, cell: (r) => <Status value={r.machine} /> },
  { key: 'diameter', title: 'D (mm)', sortable: true },
  { key: 'location', title: 'Vị trí', sortable: true },
  { key: 'unitPrice', title: 'Đơn giá VND', sortable: true, cell: (r) => money(r.unitPrice) },
  { key: 'status', title: 'Trạng thái', sortable: true, cell: (r) => <Status value={r.status} /> },
];
export function Tools() {
  const catalog = useToolCatalog(),
    [file, setFile] = useState<File>();
  const [upload, { isLoading, error, data }] = useCommandMutation();
  return (
    <>
      <Heading
        title="Danh mục dao cụ"
        description="Tra cứu thông số hình học, mã dao và trạng thái sử dụng."
        actions={
          <PermissionGuard permission="EDIT_TOOLS">
            <RouteButton to="/tools/create" primary>
              <Plus size={16} />
              Thêm dao
            </RouteButton>
          </PermissionGuard>
        }
      />
      <ListTable
        url="/tools"
        tag="Tools"
        title={
          <>
            <Wrench size={18} /> Danh sách dao cụ
          </>
        }
        searchPlaceholder="Tìm mã dao, tên dao hoặc công dụng…"
        empty="Chưa có dao phù hợp với bộ lọc"
        columns={columns}
        filters={[
          { key: 'machine', label: 'Loại máy', options: options(['PHAY', 'TIEN']) },
          { key: 'group', label: 'Nhóm dao', options: options(Object.keys(catalog?.descriptions ?? {})) },
          { key: 'brand', label: 'Hãng' },
          { key: 'diameter', label: 'D (mm)', type: 'number' },
          {
            key: 'iso',
            label: 'Vật liệu ISO',
            options: Object.entries(catalog?.isoLabels ?? {}).map(([value, label]) => ({ value, label })),
          },
        ]}
        exportUrl="/tools/export"
      />
      <PermissionGuard permission="EDIT_TOOLS">
        <Panel
          title={
            <>
              <FileSpreadsheet size={18} /> Nhập danh mục Excel
            </>
          }
        >
          <div className="file-actions">
            <label>
              Tệp Excel (.xlsx)
              <input type="file" accept=".xlsx" onChange={(e) => setFile(e.target.files?.[0])} />
            </label>
            <button
              disabled={isLoading || !file}
              onClick={() => {
                if (file) {
                  const body = new FormData();
                  body.append('file', file);
                  void upload({ url: '/tools/import', body, invalidate: ['Tools', 'Stock', 'Dashboard'] });
                }
              }}
            >
              {isLoading ? 'Đang nhập…' : 'Nhập Excel'}
            </button>
            <Download url="/tools/export" name="danh-muc-dao.xlsx">
              Tải mẫu từ danh mục
            </Download>
          </div>
          {error && <ErrorState error={error} />}
          {data && (
            <div className="feedback success">
              Đã nhập {text((data.data as { count: number }).count)} loại dao.
            </div>
          )}
        </Panel>
      </PermissionGuard>
    </>
  );
}
export function ToolForm() {
  const { id } = useParams(),
    navigate = useNavigate();
  const { data, isLoading, error } = useReadQuery({ url: '/tools/' + id, tag: 'Tools' }, { skip: !id });
  if (id && isLoading) return <Loading />;
  if (error) return <ErrorState error={error} />;
  return (
    <ToolEditor
      key={id ?? 'new'}
      tool={data?.data as Row | undefined}
      onSave={(row) => navigate('/tools/' + row._id)}
    />
  );
}
function ToolEditor({ tool, onSave }: { tool?: Row; onSave: (row: Row) => void }) {
  const catalog = useToolCatalog(),
    [draft, setDraft] = useState<Record<string, unknown>>(
      tool ?? { machine: 'PHAY', flutes: 1, unit: 'cây', status: 'ACTIVE' },
    );
  const [file, setFile] = useState<File | null>(null),
    [clear, setClear] = useState(false),
    [iso, setIso] = useState<string[]>((tool?.isoGroups as string[] | undefined) ?? []);
  const [save, { isLoading, error }] = useCommandMutation(),
    [upload, imageState] = useCommandMutation();
  const machine = text(draft.machine, 'PHAY');
  const fields = basicFields.map((f) =>
    f.key === 'group'
      ? {
          ...f,
          options: (catalog?.groups[machine] ?? []).map((value) => ({
            value,
            label: value + ' · ' + catalog?.descriptions[value],
          })),
        }
      : f,
  );
  return (
    <>
      <Heading
        title={tool ? 'Cập nhật dao ' + text(tool.code) : 'Thêm dao cụ'}
        actions={
          <RouteButton to="/tools">
            <ArrowLeft size={16} /> Danh mục dao
          </RouteButton>
        }
      />
      <div className="split">
        <Panel
          title={
            <>
              <Wrench size={18} /> Thông tin định danh, hình học và kho
            </>
          }
        >
          <Form
            fields={fields}
            values={draft}
            onChange={setDraft}
            busy={isLoading || imageState.isLoading}
            error={error ?? imageState.error}
            onSubmit={async (body) => {
              let imageId: string | null | undefined = clear ? null : undefined;
              if (file) {
                const multipart = new FormData();
                multipart.append('file', file);
                const result = await upload({ url: '/tools/attachments', body: multipart });
                if (!('data' in result) || !result.data) return;
                imageId = (result.data.data as Row)._id;
              }
              const result = await save({
                url: tool ? '/tools/' + tool._id : '/tools',
                method: tool ? 'PATCH' : 'POST',
                body: { ...body, isoGroups: iso, ...(imageId !== undefined && { imageId }) },
                invalidate: ['Tools', 'Stock', 'Modes', 'Dashboard'],
              });
              if (result.data) onSave(result.data.data as Row);
            }}
          >
            <fieldset className={styles.isoFields}>
              <legend>Nhóm vật liệu ISO</legend>
              <div className={styles.isoOptions}>
                {Object.entries(catalog?.isoLabels ?? {}).map(([code, label]) => (
                  <label key={code}>
                    <input
                      type="checkbox"
                      checked={iso.includes(code)}
                      onChange={(e) =>
                        setIso(e.target.checked ? [...iso, code] : iso.filter((v) => v !== code))
                      }
                    />
                    {label}
                  </label>
                ))}
              </div>
            </fieldset>
            <label>
              Ảnh dao
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => {
                  setClear(false);
                  setFile(e.target.files?.[0] ?? null);
                }}
              />
            </label>
            {Boolean(tool?.imageId) && !file && (
              <label className={styles.removeImage}>
                <input type="checkbox" checked={clear} onChange={(e) => setClear(e.target.checked)} />
                Gỡ ảnh đã lưu
              </label>
            )}
          </Form>
        </Panel>
        <Panel
          title={
            <>
              <Ruler size={18} /> Hình học dao
            </>
          }
        >
          <Geometry value={draft} />
        </Panel>
      </div>
    </>
  );
}
function ToolImage({ id }: { id: string }) {
  const [download, { error }] = useDownloadMutation(),
    [url, setUrl] = useState<string>();
  useEffect(() => {
    let active = true,
      value: string | undefined;
    const request = download('/tools/' + id + '/image');
    void request
      .unwrap()
      .then((result) => {
        if (active) {
          value = URL.createObjectURL(result.blob);
          setUrl(value);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
      request.abort();
      if (value) URL.revokeObjectURL(value);
    };
  }, [download, id]);
  return error ? (
    <ErrorState error={error} />
  ) : url ? (
    <img className={styles.toolImage} src={url} alt="Ảnh dao cụ" />
  ) : (
    <Loading />
  );
}
export function ToolDetail() {
  const { id } = useParams(),
    navigate = useNavigate(),
    user = useUser();
  const { data, isLoading, error } = useReadQuery({ url: '/tools/' + id, tag: 'Tools' });
  const tool = data?.data as Row | undefined;
  if (isLoading) return <Loading />;
  if (error || !tool) return <ErrorState error={error} />;
  return (
    <>
      <Heading
        title={text(tool.code) + ' · ' + text(tool.name)}
        actions={
          <>
            <RouteButton to="/tools">
              <ArrowLeft size={16} /> Danh mục dao
            </RouteButton>
            <PermissionGuard permission="EDIT_TOOLS">
              <RouteButton to={'/tools/' + id + '/edit'} primary>
                <Pencil size={16} /> Sửa dao
              </RouteButton>
            </PermissionGuard>
            <PermissionGuard permission="DELETE_TOOLS">
              <Action
                command={{
                  url: '/tools/' + id,
                  method: 'DELETE',
                  invalidate: ['Tools', 'Stock', 'Modes', 'Dashboard'],
                }}
                confirm="Lưu trữ mã dao này?"
                danger
                onSuccess={() => navigate('/tools')}
              >
                Lưu trữ
              </Action>
            </PermissionGuard>
          </>
        }
      />
      <div className="split">
        <Panel
          title={
            <>
              <Wrench size={18} /> Thông tin dao
            </>
          }
          actions={<Status value={tool.status} />}
        >
          <Definition
            row={tool}
            fields={basicFields
              .filter((f) => f.key !== 'code' && f.key !== 'name')
              .map((f) => [f.key, f.label])}
          />
        </Panel>
        <div className={styles.detailAside}>
          <Panel
            title={
              <>
                <Ruler size={18} /> Hình học dao
              </>
            }
          >
            <Geometry value={tool} />
          </Panel>
          {Boolean(tool.imageId) && (
            <Panel
              title={
                <>
                  <Image size={18} /> Ảnh dao cụ
                </>
              }
            >
              <ToolImage id={tool._id} />
            </Panel>
          )}
        </div>
      </div>
      <ModeList tool={tool} />
      {user?.permissions.includes('MANAGE_STOCK') && (
        <RouteButton to={'/inventory/price-history?toolId=' + id}>Lịch sử đơn giá nhập</RouteButton>
      )}
    </>
  );
}
