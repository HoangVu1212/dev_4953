import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowDown,
  ArrowDownUp,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Download as DownloadIcon,
  Inbox,
  Search,
  X,
} from 'lucide-react';
import {
  useCommandMutation,
  useDownloadMutation,
  useListQuery,
  type Command,
  type Row,
  type Tag,
} from './api/api';
export const text = (value: unknown, fallback = '—') =>
  value === null || value === undefined || value === ''
    ? fallback
    : typeof value === 'object'
      ? JSON.stringify(value)
      : String(value);
export const number = (value: unknown) => Number(value) || 0;
export const money = (v: unknown) => new Intl.NumberFormat('vi-VN').format(number(v));
export const timestamp = (v: unknown) =>
  typeof v === 'string' && !Number.isNaN(new Date(v).getTime())
    ? new Intl.DateTimeFormat('vi-VN', {
        dateStyle: 'short',
        timeStyle: 'short',
        timeZone: 'Asia/Ho_Chi_Minh',
      }).format(new Date(v))
    : text(v);
export const errorText = (e: unknown) => {
  if (
    e &&
    typeof e === 'object' &&
    'data' in e &&
    e.data &&
    typeof e.data === 'object' &&
    'message' in e.data
  ) {
    const details =
      'errors' in e.data && Array.isArray(e.data.errors)
        ? e.data.errors.map((d) => (d.path ? d.path + ' · ' + d.message : d.message)).filter(Boolean)
        : [];
    return [String(e.data.message), ...details].join(' — ');
  }
  return 'Không thể kết nối hoặc thực hiện thao tác. Vui lòng thử lại.';
};
export const labels: Record<string, string> = {
  ACTIVE: 'Đang hoạt động',
  INACTIVE: 'Ngừng sử dụng',
  LOCKED: 'Đã khóa',
  DISABLED: 'Vô hiệu hóa',
  PENDING_ACTIVATION: 'Chờ kích hoạt',
  PENDING: 'Chờ thực hiện',
  IN_PROGRESS: 'Đang thực hiện',
  DONE: 'Hoàn thành',
  SKIPPED: 'Bỏ qua',
  DRAFT: 'Bản nháp',
  CHECKED: 'Đã kiểm tra',
  APPROVED: 'Đã phê duyệt',
  ARCHIVED: 'Lưu trữ',
  PHAY: 'Phay',
  TIEN: 'Tiện',
  IN: 'Nhập dao mới',
  OUT: 'Xuất dao',
  RETURN_USED: 'Thu hồi dao',
  SCRAP: 'Báo hỏng / loại bỏ',
  ADMIN: 'Quản trị viên',
  ENGINEER: 'Kỹ thuật CAM / SX',
  TOOL_CRIB: 'Thủ kho dao / QC',
  OPERATOR: 'Vận hành CNC',
};
export function Status({ value }: { value: unknown }) {
  const key = text(value, '');
  if (!key) return <>—</>;
  return <span className={'status status-' + key.toLowerCase()}>{labels[key] ?? key}</span>;
}
export const ErrorState = ({ error }: { error: unknown }) => (
  <div className="feedback failure" role="alert">
    <AlertCircle size={18} />
    {errorText(error)}
  </div>
);
export const Empty = ({ children = 'Chưa có dữ liệu phù hợp' }: { children?: ReactNode }) => (
  <div className="empty">
    <span className="empty-icon" aria-hidden="true">
      <Inbox size={22} />
    </span>
    <span>{children}</span>
  </div>
);
export const Loading = () => (
  <div className="loading" role="status" aria-label="Đang tải">
    {[1, 2, 3].map((i) => (
      <div key={i} />
    ))}
  </div>
);
export function Heading({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className="actions">{actions}</div>}
    </div>
  );
}
export function Panel({
  title,
  actions,
  children,
  tone = 'cream',
}: {
  title?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  tone?: string;
}) {
  return (
    <section className="panel">
      {(title || actions) && (
        <header className={'panel-head ' + tone}>
          {title ? <h2>{title}</h2> : null}
          {actions && <div className="actions">{actions}</div>}
        </header>
      )}
      <div className="panel-body">{children}</div>
    </section>
  );
}
export type Option = { value: string; label: string };
export const options = (values: string[]) =>
  values.map((value) => ({ value, label: labels[value] ?? value }));
export interface Column {
  key: string;
  title: string;
  cell?: (row: Row) => ReactNode;
  sortable?: boolean;
}
export function Grid({
  columns,
  rows,
  onSort,
  sort,
  order,
}: {
  columns: Column[];
  rows: Row[];
  onSort?: (key: string) => void;
  sort?: string;
  order?: string;
}) {
  if (!rows.length) return <Empty />;
  return (
    <div className="table-scroll" tabIndex={0} role="region" aria-label="Bảng dữ liệu">
      <table className="data-table">
        <thead>
          <tr>
            {columns.map((c) => (
              <th
                key={c.key}
                scope="col"
                aria-sort={sort === c.key ? (order === 'asc' ? 'ascending' : 'descending') : undefined}
              >
                {c.sortable && onSort ? (
                  <button type="button" className="th-button" onClick={() => onSort(c.key)}>
                    {c.title}
                    {sort === c.key ? (
                      order === 'asc' ? (
                        <ArrowUp size={13} />
                      ) : (
                        <ArrowDown size={13} />
                      )
                    ) : (
                      <ArrowDownUp size={13} />
                    )}
                  </button>
                ) : (
                  c.title
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row._id}>
              {columns.map((c) => (
                <td key={c.key} data-numeric={typeof row[c.key] === 'number' ? '' : undefined}>
                  {c.cell ? c.cell(row) : text(row[c.key])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export interface Filter {
  key: string;
  label: string;
  options?: Option[];
  type?: string;
}
export function ListTable({
  url,
  tag,
  columns,
  filters = [],
  fixed = {},
  exportUrl,
  actions,
  empty,
  title,
  searchPlaceholder = 'Tìm kiếm…',
}: {
  url: string;
  tag: Tag;
  columns: Column[];
  filters?: Filter[];
  fixed?: Record<string, string>;
  exportUrl?: string;
  actions?: ReactNode;
  empty?: string;
  title?: ReactNode;
  searchPlaceholder?: string;
}) {
  const [search, setSearch] = useState(''),
    [q, setQuery] = useState(''),
    [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Record<string, string>>({}),
    [sort, setSort] = useState<string>(),
    [order, setOrder] = useState('desc');
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);
  const params = {
    ...Object.fromEntries(Object.entries(selected).filter(([, value]) => value !== '')),
    ...fixed,
    q,
    page,
    sort,
    order,
    limit: 20,
  };
  const { currentData, isFetching, error, refetch } = useListQuery({ url, tag, params });
  const total = currentData?.meta.total ?? 0,
    pages = Math.max(1, Math.ceil(total / 20));
  useEffect(() => {
    if (currentData && page > pages) setPage(pages);
  }, [currentData, page, pages]);
  const exportQuery = new URLSearchParams(
    Object.entries({ ...selected, ...fixed, q, sort, order }).filter((item): item is [string, string] =>
      Boolean(item[1]),
    ),
  );
  return (
    <Panel title={title}>
      <div className="filterbar no-print">
        <label className="search">
          <Search size={17} aria-hidden="true" />
          <input
            aria-label="Tìm kiếm"
            placeholder={searchPlaceholder}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        {filters.map((f) => (
          <label key={f.key}>
            <span>{f.label}</span>
            {f.options ? (
              <select
                value={selected[f.key] ?? ''}
                onChange={(e) => {
                  setSelected({ ...selected, [f.key]: e.target.value });
                  setPage(1);
                }}
              >
                <option value="">Tất cả</option>
                {f.options.map((o) => (
                  <option value={o.value} key={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type={f.type ?? 'text'}
                value={selected[f.key] ?? ''}
                onChange={(e) => {
                  setSelected({ ...selected, [f.key]: e.target.value });
                  setPage(1);
                }}
              />
            )}
          </label>
        ))}
        {(search || Object.values(selected).some(Boolean) || exportUrl || actions) && (
          <div className="actions table-actions">
            {(search || Object.values(selected).some(Boolean)) && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setSelected({});
                  setPage(1);
                }}
              >
                Bỏ lọc
              </button>
            )}
            {exportUrl && (
              <Download
                url={
                  exportUrl + (exportQuery.size ? (exportUrl.includes('?') ? '&' : '?') + exportQuery : '')
                }
                name="nakano.xlsx"
              >
                Xuất Excel
              </Download>
            )}
            {actions}
          </div>
        )}
      </div>
      {error ? (
        <>
          <ErrorState error={error} />
          <button onClick={refetch}>Thử lại</button>
        </>
      ) : isFetching && !currentData ? (
        <Loading />
      ) : currentData?.data.length ? (
        <Grid
          rows={currentData.data}
          columns={columns}
          sort={sort}
          order={order}
          onSort={(key) => {
            setOrder(sort === key && order === 'asc' ? 'desc' : 'asc');
            setSort(key);
            setPage(1);
          }}
        />
      ) : (
        <Empty>{empty}</Empty>
      )}
      <div className="pager no-print" aria-label="Phân trang" role="group">
        <span>
          {total ? money((page - 1) * 20 + 1) + '–' + money(Math.min(page * 20, total)) + ' / ' : ''}
          {money(total)} kết quả
        </span>
        <div>
          <button aria-label="Trang trước" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            <ChevronLeft size={16} />
          </button>
          <span>
            Trang {page} / {pages}
          </span>
          <button aria-label="Trang sau" disabled={page >= pages} onClick={() => setPage(page + 1)}>
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
    </Panel>
  );
}
export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function Download({ url, name, children }: { url: string; name: string; children: ReactNode }) {
  const [download, { isLoading, error }] = useDownloadMutation();
  return (
    <>
      <button
        disabled={isLoading}
        onClick={async () => {
          try {
            const result = await download(url).unwrap();
            saveBlob(result.blob, result.name ?? name);
          } catch {
            /* feedback below */
          }
        }}
      >
        <DownloadIcon size={16} />
        {isLoading ? 'Đang tải…' : children}
      </button>
      {error && <ErrorState error={error} />}
    </>
  );
}
export function Action({
  command,
  children,
  confirm,
  onSuccess,
  danger = false,
}: {
  command: Command;
  children: ReactNode;
  confirm?: string;
  onSuccess?: (value: unknown) => void;
  danger?: boolean;
}) {
  const [run, { isLoading, error }] = useCommandMutation();
  const [done, setDone] = useState(false),
    [open, setOpen] = useState(false);
  const execute = async () => {
    setOpen(false);
    setDone(false);
    try {
      const response = await run(command).unwrap();
      setDone(true);
      onSuccess?.(response.data);
    } catch {
      /* feedback below */
    }
  };
  return (
    <>
      <button
        className={danger ? 'danger' : ''}
        disabled={isLoading}
        onClick={() => {
          if (confirm) setOpen(true);
          else void execute();
        }}
      >
        {isLoading ? 'Đang xử lý…' : children}
      </button>
      {open && (
        <Modal title="Xác nhận thao tác" onClose={() => setOpen(false)}>
          <p>{confirm}</p>
          <div className="actions">
            <button onClick={() => setOpen(false)}>Hủy</button>
            <button className={danger ? 'danger' : 'primary'} onClick={() => void execute()}>
              Xác nhận
            </button>
          </div>
        </Modal>
      )}
      {error && <ErrorState error={error} />}
      {done && (
        <span className="feedback success" role="status">
          Đã lưu
        </span>
      )}
    </>
  );
}
export function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    return () => element.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="modal no-print"
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (
          event.clientX < bounds.left ||
          event.clientX > bounds.right ||
          event.clientY < bounds.top ||
          event.clientY > bounds.bottom
        )
          onClose();
      }}
    >
      <header className="modal-title">
        <h2>{title}</h2>
        <button type="button" className="icon-button" aria-label="Đóng" onClick={onClose}>
          <X size={20} />
        </button>
      </header>
      <div className="modal-content">{children}</div>
    </dialog>
  );
}
export const RouteButton = ({
  to,
  children,
  primary = false,
}: {
  to: string;
  children: ReactNode;
  primary?: boolean;
}) => (
  <Link className={'button' + (primary ? ' primary' : '')} to={to}>
    {children}
  </Link>
);
export const Definition = ({
  row,
  fields,
}: {
  row: Record<string, unknown>;
  fields: Array<[string, string]>;
}) => (
  <dl className="definition">
    {fields.map(([key, label]) => (
      <div key={key}>
        <dt>{label}</dt>
        <dd>{text(row[key])}</dd>
      </div>
    ))}
  </dl>
);
