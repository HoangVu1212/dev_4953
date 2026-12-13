# Trạng thái triển khai

| Phạm vi                                        | Trạng thái  | Phạm vi kiểm tra                                                         |
| ---------------------------------------------- | ----------- | ------------------------------------------------------------------------ |
| Phân tích và ma trận hàm HTML gốc              | IMPLEMENTED | Đối chiếu mã nguồn, trường dữ liệu, vai trò và công thức                 |
| Workspace, Vite, Express, cấu hình và Swagger  | IMPLEMENTED | Frontend và backend khởi động cục bộ                                     |
| MongoDB Atlas và seed ADMIN                    | TESTED      | Ping Atlas, seed và đăng nhập thật                                       |
| Gmail SMTP                                     | TESTED      | Xác thực SMTP, kiểm thử luồng gửi bằng stub                              |
| JWT, RBAC và vòng đời tài khoản                | TESTED      | Jest và Supertest trên MongoDB test                                      |
| Bản vẽ, Version, công đoạn và tổng hợp         | TESTED      | Luồng tạo, sửa, phiên bản, đồng bộ và SKIPPED                            |
| Danh mục dao, nhập/xuất và SVG                 | IMPLEMENTED | API và React. CRUD và liên kết có test                                   |
| Chế độ cắt phay, tiện và Override              | TESTED      | Test công thức và dữ liệu không hợp lệ                                   |
| Kho dao, giao dịch và xuất theo bộ             | TESTED      | Test đồng thời, số dư, đơn giá, cảnh báo và idempotency                  |
| Tool Sheet, ký duyệt, Revision và bảng lắp dao | TESTED      | API, bàn phím, snapshot, xuất CSV và hạn chế vai trò                     |
| In A4 ngang và lưu PDF từ trình duyệt          | IMPLEMENTED | CSS in và nút thao tác. Chưa kiểm tra bản in trên trình duyệt            |
| Dashboard, thông báo thời gian thực và email   | IMPLEMENTED | Smoke test Dashboard trên Atlas. Chưa thử Socket.IO bằng hai trình duyệt |
| Cấu hình và sao lưu có xác nhận                | TESTED      | Test RBAC, bản xem trước, schema và lọc bí mật                           |
| Migration HTML                                 | TESTED      | Dry-run và nhập thử dữ liệu cũ vào database riêng                        |
| Tài liệu vận hành, sơ đồ và hướng dẫn          | IMPLEMENTED | README và tài liệu trong thư mục docs                                    |
| Kiểm tra bố cục trực quan                      | BLOCKED     | Host xem trước trình duyệt trong phiên không khả dụng                    |

Môi trường Atlas chỉ được dùng để seed, kiểm tra kết nối và xác thực ADMIN. Dữ liệu thử nghiệp vụ dùng MongoDB replica set tạm. Gói sao lưu JSON và migration dùng các giới hạn tại README và Quy tắc nghiệp vụ.

## Kiểm tra cuối

TypeScript, ESLint và build production của hai workspace đều đạt. Jest và Supertest đạt 18 ca trên MongoDB tạm. Vitest và Testing Library đạt 4 ca. Frontend, health, OpenAPI, đăng nhập ADMIN và Dashboard phản hồi HTTP 200 trong lần kiểm tra tích hợp cục bộ với Atlas.

## Kiểm tra tính độc lập với HTML tham chiếu

Bản HTML gốc được chuyển sang thư mục dev_vip_pro_reference bên cạnh dự án và được kiểm tra bằng SHA-256. Đã xóa cache cài đặt trong dự án và build sạch khi thư mục gốc chỉ còn mã nguồn ứng dụng mới.

TypeScript, ESLint, build và 26 ca kiểm thử đều đạt. Bản build backend và Vite được khởi động lại trên cổng riêng. Trang đăng nhập tải entry React, đăng nhập ADMIN và API chế độ cắt trả HTTP 200, Socket.IO kết nối với JWT. Backend trả 404 cho đường dẫn HTML cũ và Vite chặn truy cập file tham chiếu bên ngoài workspace.
