import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Boxes,
  CalendarDays,
  CircleAlert,
  ClipboardList,
  FileStack,
  ListChecks,
  Trash2,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useUser } from '../../app/store';
import { useReadQuery, type Row } from '../../shared/api/api';
import {
  Empty,
  ErrorState,
  Grid,
  Heading,
  Loading,
  Panel,
  RouteButton,
  Status,
  labels,
  money,
  text,
  timestamp,
} from '../../shared/ui';
import styles from './Dashboard.module.css';

type Point = { _id: string; count: number };
interface Overview {
  stock: {
    count: number;
    available: number;
    stockNew: number;
    stockUsed: number;
    stockInUse: number;
    low: number;
    zero: number;
  };
  drawings: number;
  stages: number;
  sheets: number;
  pending: number;
  approved: number;
  statistics: {
    tools: Point[];
    stages: Point[];
    sheets: Point[];
    top: Point[];
    trend: Array<{ _id: string; incoming: number; outgoing: number }>;
    totals: Array<Point & { quantity: number }>;
  };
}
interface DashboardAlerts {
  stock: Row[];
  count: number;
  openStages: number;
  checked: number;
}
const axisTick = { fontSize: 12, fill: '#506174' };
const tooltip = { borderRadius: 10, borderColor: '#dce4ec', boxShadow: '0 8px 22px #16233414', fontSize: 13 };
const gridStroke = '#dce4ec';
const palette = { primary: '#0e766e', blue: '#42668c', slate: '#657a8f', amber: '#a16d28' };

function Metric({
  to,
  icon: Icon,
  label,
  value,
  detail,
  tone,
}: {
  to: string;
  icon: LucideIcon;
  label: string;
  value: number;
  detail: string;
  tone: 'blue' | 'slate' | 'teal' | 'amber';
}) {
  return (
    <Link to={to} className={styles.metric} data-tone={tone}>
      <div className={styles.metricTop}>
        <span className={styles.metricIcon}>
          <Icon size={19} strokeWidth={1.75} />
        </span>
        <ArrowUpRight className={styles.metricArrow} size={16} aria-hidden="true" />
      </div>
      <span className={styles.metricLabel}>{label}</span>
      <strong className="metric-value">{money(value)}</strong>
      <span className={styles.metricDetail}>{detail}</span>
    </Link>
  );
}

function Bars({ data, color }: { data: Point[]; color: string }) {
  if (!data.length) return <Empty />;
  return (
    <div
      className={styles.chartScroll}
      tabIndex={data.length > 8 ? 0 : undefined}
      role="region"
      aria-label="Biểu đồ số lượng"
    >
      <ResponsiveContainer height={Math.max(205, data.length * 31 + 34)} width="100%" minWidth={0}>
        <BarChart layout="vertical" data={data.map((row) => ({ ...row, label: labels[row._id] ?? row._id }))}>
          <CartesianGrid horizontal={false} stroke={gridStroke} strokeDasharray="3 4" />
          <XAxis type="number" tick={axisTick} allowDecimals={false} axisLine={false} tickLine={false} />
          <YAxis
            type="category"
            dataKey="label"
            width={120}
            tick={axisTick}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip contentStyle={tooltip} cursor={{ fill: '#f3f6f9' }} />
          <Bar dataKey="count" name="Số lượng" fill={color} radius={[0, 5, 5, 0]} maxBarSize={18} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function StockAlerts({
  data,
  error,
  loading,
}: {
  data?: DashboardAlerts;
  error?: unknown;
  loading: boolean;
}) {
  return (
    <Panel
      title={
        <>
          <CircleAlert size={19} />
          Cảnh báo tồn kho
        </>
      }
      tone="amber"
      actions={
        <Link to="/inventory/alerts" className={styles.panelLink}>
          Xem tất cả <ArrowRight size={15} aria-hidden="true" />
        </Link>
      }
    >
      {loading ? (
        <Loading />
      ) : error ? (
        <ErrorState error={error} />
      ) : data?.stock.length ? (
        <ul className={styles.alertList}>
          {data.stock.slice(0, 5).map((row) => (
            <li key={row._id}>
              <div>
                <Link to={'/tools/' + row._id}>{text(row.code)}</Link>
                <small>
                  {text(row.location, 'Chưa có vị trí')} · Tối thiểu {money(row.minStock)}
                </small>
              </div>
              <span className={'status ' + (Number(row.available) === 0 ? 'status-scrap' : 'status-pending')}>
                Còn {money(row.available)}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>Chưa có dao dưới mức tồn tối thiểu</Empty>
      )}
    </Panel>
  );
}

export function Dashboard() {
  const user = useUser();
  const canEdit = Boolean(user?.permissions.includes('EDIT_PROCESS'));
  const canManageStock = Boolean(user?.permissions.includes('MANAGE_STOCK'));
  const canSeeMovements = canEdit || canManageStock;
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [groupBy, setGroup] = useState('month');
  const req = useReadQuery({
    url: '/dashboard/overview',
    tag: 'Dashboard',
    params: { from: from || undefined, to: to || undefined, groupBy },
  });
  const alerts = useReadQuery({ url: '/dashboard/alerts', tag: 'Dashboard' });
  const recent = useReadQuery(
    { url: '/dashboard/recent-transactions', tag: 'Dashboard' },
    { skip: !canManageStock },
  );
  const value = req.data?.data as Overview | undefined;
  const stats = value?.statistics;
  const warning = alerts.data?.data as DashboardAlerts | undefined;
  const totals = Object.fromEntries((stats?.totals ?? []).map((row) => [row._id, row]));

  return (
    <>
      <Heading
        title="Tổng quan xưởng CNC"
        description="Theo dõi tiến độ sản xuất, tài liệu tác nghiệp và tình trạng kho dao."
        actions={
          <RouteButton to="/inventory" primary>
            <Boxes size={17} />
            Mở kho dao
          </RouteButton>
        }
      />
      <section className={styles.reportFilters} aria-label="Kỳ thống kê">
        <div className={styles.filterHeading}>
          <span className={styles.filterIcon}>
            <CalendarDays size={18} aria-hidden="true" />
          </span>
          <span>Kỳ thống kê</span>
        </div>
        <label>
          Từ ngày
          <input
            type="date"
            value={from}
            max={to || undefined}
            onChange={(event) => setFrom(event.target.value)}
          />
        </label>
        <label>
          Đến ngày
          <input
            type="date"
            value={to}
            min={from || undefined}
            onChange={(event) => setTo(event.target.value)}
          />
        </label>
        <label>
          Nhóm theo
          <select value={groupBy} onChange={(event) => setGroup(event.target.value)}>
            <option value="day">Ngày</option>
            <option value="month">Tháng</option>
            <option value="year">Năm</option>
          </select>
        </label>
        {(from || to || groupBy !== 'month') && (
          <button
            type="button"
            onClick={() => {
              setFrom('');
              setTo('');
              setGroup('month');
            }}
          >
            Đặt lại
          </button>
        )}
      </section>

      <div aria-busy={req.isFetching}>
        {req.isLoading ? (
          <Loading />
        ) : req.error ? (
          <ErrorState error={req.error} />
        ) : (
          value && (
            <section className={styles.metrics} aria-label="Chỉ số tổng quan">
              <Metric
                to="/drawings"
                tone="blue"
                icon={FileStack}
                label="Bản vẽ"
                value={value.drawings}
                detail={money(value.stages) + ' công đoạn'}
              />
              <Metric
                to="/tool-sheets"
                tone="slate"
                icon={ClipboardList}
                label="Phiếu tác nghiệp"
                value={value.sheets}
                detail={
                  money(value.approved) +
                  ' đã phát hành' +
                  (canEdit ? ' · ' + money(value.pending) + ' chờ duyệt' : '')
                }
              />
              <Metric
                to="/inventory"
                tone="teal"
                icon={Wrench}
                label="Dao khả dụng"
                value={value.stock.available}
                detail={money(value.stock.count) + ' loại dao'}
              />
              <Metric
                to="/inventory/alerts"
                tone="amber"
                icon={CircleAlert}
                label="Mã dao tồn thấp"
                value={value.stock.low}
                detail={money(value.stock.zero) + ' mã hết hàng'}
              />
            </section>
          )
        )}

        <div className={styles.operations}>
          {canSeeMovements && (
            <Panel
              title={
                <>
                  <Boxes size={19} />
                  Nhập và xuất dao
                </>
              }
            >
              {req.isLoading ? (
                <Loading />
              ) : req.error ? (
                <ErrorState error={req.error} />
              ) : (
                <>
                  <dl className={styles.totals}>
                    <div>
                      <dt>
                        <ArrowDownLeft size={16} aria-hidden="true" /> Lượt nhập
                      </dt>
                      <dd>{money(totals.IN?.count ?? 0)}</dd>
                    </div>
                    <div>
                      <dt>
                        <ArrowUpRight size={16} aria-hidden="true" /> Lượt xuất
                      </dt>
                      <dd>{money(totals.OUT?.count ?? 0)}</dd>
                    </div>
                    <div>
                      <dt>
                        <Trash2 size={14} aria-hidden="true" /> Dao loại bỏ
                      </dt>
                      <dd>{money(totals.SCRAP?.quantity ?? 0)}</dd>
                    </div>
                  </dl>
                  {stats?.trend.length ? (
                    <ResponsiveContainer width="100%" height={232} minWidth={0}>
                      <LineChart data={stats.trend} margin={{ top: 5, right: 16, bottom: 0, left: 0 }}>
                        <CartesianGrid vertical={false} stroke={gridStroke} strokeDasharray="3 4" />
                        <XAxis
                          dataKey="_id"
                          tick={axisTick}
                          minTickGap={28}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          width={36}
                          allowDecimals={false}
                          tick={axisTick}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip contentStyle={tooltip} />
                        <Legend iconType="circle" iconSize={8} />
                        <Line
                          type="monotone"
                          dataKey="incoming"
                          name="Nhập dao"
                          stroke={palette.primary}
                          strokeWidth={2.5}
                          dot={stats.trend.length === 1}
                        />
                        <Line
                          type="monotone"
                          dataKey="outgoing"
                          name="Xuất dao"
                          stroke={palette.blue}
                          strokeDasharray="5 3"
                          strokeWidth={2.5}
                          dot={stats.trend.length === 1}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  ) : (
                    <Empty>Chưa có giao dịch trong kỳ thống kê</Empty>
                  )}
                </>
              )}
            </Panel>
          )}
          <StockAlerts data={warning} loading={alerts.isLoading} error={alerts.error} />
        </div>
        {warning && (warning.openStages > 0 || (canEdit && warning.checked > 0)) && (
          <section className={styles.attention} aria-label="Việc cần theo dõi">
            <span className={styles.attentionTitle}>
              <ListChecks size={18} />
              Việc cần theo dõi
            </span>
            {warning.openStages > 0 && (
              <Link to="/drawings">
                <strong>{money(warning.openStages)}</strong> công đoạn chưa hoàn thành
              </Link>
            )}
            {canEdit && warning.checked > 0 && (
              <Link to="/tool-sheets">
                <strong>{money(warning.checked)}</strong> phiếu chờ duyệt
              </Link>
            )}
          </section>
        )}
        {canManageStock && (
          <Panel
            title="Giao dịch kho gần đây"
            actions={
              <Link className={styles.panelLink} to="/inventory/transactions">
                Xem lịch sử <ArrowRight size={15} aria-hidden="true" />
              </Link>
            }
          >
            {recent.isLoading ? (
              <Loading />
            ) : recent.error ? (
              <ErrorState error={recent.error} />
            ) : (
              <Grid
                rows={(recent.data?.data ?? []) as Row[]}
                columns={[
                  { key: 'createdAt', title: 'Thời điểm', cell: (row) => timestamp(row.createdAt) },
                  { key: 'toolCode', title: 'Mã dao' },
                  { key: 'type', title: 'Loại giao dịch', cell: (row) => <Status value={row.type} /> },
                  { key: 'quantity', title: 'Số lượng' },
                ]}
              />
            )}
          </Panel>
        )}
        {stats && value && (
          <div className={styles.charts}>
            <Panel title="Tiến độ công đoạn">
              <Bars data={stats.stages} color={palette.primary} />
            </Panel>
            <Panel title="Vòng đời phiếu tác nghiệp">
              <Bars data={stats.sheets} color={palette.blue} />
            </Panel>
            <Panel title="Phân loại dao theo nhóm">
              <Bars data={stats.tools} color={palette.slate} />
            </Panel>
            <Panel title="Tình trạng tồn kho">
              <Bars
                color={palette.primary}
                data={[
                  { _id: 'Mới', count: value.stock.stockNew },
                  { _id: 'Tái sử dụng', count: value.stock.stockUsed },
                  { _id: 'Đang lắp', count: value.stock.stockInUse },
                ]}
              />
            </Panel>
            {canSeeMovements && (
              <Panel title="Dao được xuất nhiều">
                <Bars data={stats.top} color={palette.amber} />
              </Panel>
            )}
          </div>
        )}
      </div>
    </>
  );
}
