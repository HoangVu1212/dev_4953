import { Link } from 'react-router-dom';
import { ArrowUpRight, Bell, Check, CheckCheck } from 'lucide-react';
import { Action, Heading, ListTable, text, timestamp } from '../../shared/ui';
export function Notifications() {
  return (
    <>
      <Heading
        title="Thông báo"
        description="Theo dõi các cập nhật nghiệp vụ được gửi đến tài khoản của bạn."
        actions={
          <Action
            command={{ url: '/notifications/read-all', method: 'PATCH', invalidate: ['Notifications'] }}
          >
            <CheckCheck size={16} /> Đánh dấu tất cả đã đọc
          </Action>
        }
      />
      <ListTable
        url="/notifications"
        tag="Notifications"
        title={
          <>
            <Bell size={18} /> Hộp thông báo
          </>
        }
        searchPlaceholder="Tìm nội dung thông báo…"
        empty="Không có thông báo phù hợp"
        columns={[
          { key: 'title', title: 'Thông báo', sortable: true, cell: (r) => <strong>{text(r.title)}</strong> },
          { key: 'body', title: 'Nội dung' },
          { key: 'createdAt', title: 'Thời gian', sortable: true, cell: (r) => timestamp(r.createdAt) },
          {
            key: 'readAt',
            title: 'Trạng thái',
            cell: (r) => (
              <span className={'status ' + (r.readAt ? 'status-archived' : 'status-in_progress')}>
                {r.readAt ? 'Đã đọc' : 'Chưa đọc'}
              </span>
            ),
          },
          {
            key: 'actions',
            title: 'Thao tác',
            cell: (r) => (
              <div className="actions">
                {typeof r.link === 'string' && r.link.startsWith('/') && (
                  <Link className="button" to={r.link}>
                    Mở <ArrowUpRight size={14} />
                  </Link>
                )}
                {!r.readAt && (
                  <Action
                    command={{
                      url: '/notifications/' + r._id + '/read',
                      method: 'PATCH',
                      invalidate: ['Notifications'],
                    }}
                  >
                    <Check size={15} /> Đánh dấu đã đọc
                  </Action>
                )}
              </div>
            ),
          },
        ]}
        filters={[
          {
            key: 'unread',
            label: 'Trạng thái',
            options: [
              { value: 'true', label: 'Chưa đọc' },
              { value: 'false', label: 'Đã đọc' },
            ],
          },
        ]}
      />
    </>
  );
}
