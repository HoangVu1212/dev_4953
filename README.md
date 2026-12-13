# Nakano Precision CNC

Hệ thống quản lý dao cụ và tài liệu tác nghiệp CNC cho Công ty TNHH Nakano Precision, Chi nhánh Quảng Nam. Giao diện React được viết mới từ các yêu cầu nghiệp vụ và nhận diện đã phân tích. Express phục vụ API và Socket.IO. MongoDB Atlas lưu dữ liệu nghiệp vụ tập trung.

## Chạy trên máy phát triển

Cần Node.js 22 trở lên, npm, kết nối tới MongoDB Atlas và Gmail SMTP nếu dùng luồng gửi email.

```sh
npm install
npm run seed:admin
npm run dev
```

- Giao diện tại [localhost:5173](http://localhost:5173).
- API và Swagger tại [localhost:5000/api-docs](http://localhost:5000/api-docs).
- Dùng `npm run dev:frontend` hoặc `npm run dev:backend` để chạy từng phần.
- Seed chỉ tạo ADMIN nếu email chưa tồn tại. Lần chạy lại giữ mật khẩu và hồ sơ hiện có.

## Cấu hình

Tạo `backend/.env` từ `backend/.env.example` khi chuyển sang máy khác. `MONGODB_URI` lấy từ Atlas với thông tin đăng nhập đã mã hóa URL khi cần. `MONGODB_DB` mặc định là `CNC_HoangVu_Dev`. Cấp quyền đọc và ghi vào database đó cho tài khoản cơ sở dữ liệu và cấu hình Network Access của Atlas cho máy chạy backend.

Tạo hai chuỗi dài, ngẫu nhiên và độc lập cho `JWT_ACCESS_SECRET` và `JWT_REFRESH_SECRET`. `ADMIN_EMAIL`, `ADMIN_NAME` và `ADMIN_PASSWORD` được dùng khi chạy seed. Để dùng Gmail, thiết lập `EMAIL_HOST=smtp.gmail.com`, `EMAIL_PORT=587`, `EMAIL_SECURE=false`, địa chỉ Gmail và App Password. JWT, mật khẩu quản trị và Gmail App Password chỉ đi vào môi trường backend.

Tạo `frontend/.env` từ `frontend/.env.example` nếu địa chỉ khác mặc định. `CLIENT_URL` ở backend phải khớp origin của frontend. Trong production, dùng HTTPS và triển khai frontend cùng site với API để cookie `SameSite=Strict` hoạt động. Nếu có reverse proxy, đặt `TRUST_PROXY` theo số chặng proxy thực tế.

## Tính độc lập của ứng dụng

Vite khởi tạo React từ `frontend/index.html`. Frontend dùng Redux Toolkit, RTK Query, REST API và Socket.IO. Backend Express/TypeScript xử lý xác thực, phân quyền và dữ liệu MongoDB Atlas. Các phép tính chế độ cắt và biến động kho có thể kiểm thử riêng bằng TypeScript.

Bản HTML tham chiếu được lưu bên ngoài thư mục dự án trên máy hiện tại. Có thể chạy `npm run build` và `npm run dev` từ thư mục này khi chỉ có mã nguồn mới và cấu hình môi trường.

## Sử dụng theo vai trò

| Vai trò   | Công việc                                                                                                                      |
| --------- | ------------------------------------------------------------------------------------------------------------------------------ |
| ADMIN     | Cấp tài khoản, phân quyền, khóa hoặc thu hồi phiên, quản lý tất cả nghiệp vụ, gửi lại email, sao lưu và khôi phục              |
| ENGINEER  | Quản lý bản vẽ và công đoạn, lập và ký phiếu, tạo Revision, quản lý danh mục dao và thông số cắt                               |
| TOOL_CRIB | Xem Tool Sheet phát hành, chuẩn bị dao, ghi nhập xuất thu hồi loại bỏ, xuất theo bộ và theo dõi giá                            |
| OPERATOR  | Tra cứu bản vẽ, dao cụ, thông số cắt và tồn khả dụng, đọc hoặc in tài liệu và danh sách lắp dao đã phát hành                   |

Tại **Nguồn bản vẽ & Công đoạn**, tạo bản vẽ và Routing Pipeline. Từ công đoạn gia công, chọn **Lập phiếu**, nhập dữ liệu, thêm dao, lưu bản nháp và ký kiểm tra rồi phê duyệt. Để thay đổi nội dung đã phát hành, tạo Revision mới. Trong **Danh sách lắp dao**, kiểm tra ổ T, số lượng và cảnh báo thiếu. ADMIN và TOOL_CRIB có thể xem trước và xác nhận giao dịch theo bộ.

## Sao lưu, khôi phục và chuyển dữ liệu HTML

Trong **Sao lưu & Khôi phục**, tải gói JSON hoặc chọn gói để kiểm tra. Màn hình xem trước hiển thị số bản ghi thêm được và xung đột. Nhập `RESTORE` để xác nhận. Dữ liệu khôi phục được thêm theo ID, các bản ghi đang tồn tại giữ nguyên. Gói JSON nghiệp vụ gồm metadata bản vẽ, công đoạn, dao, thông số, tồn kho, giao dịch và Tool Sheet. Tệp PDF và ảnh được lưu riêng trong MongoDB.

Để chuyển dữ liệu từ HTML, xuất gói JSON bằng chức năng sao lưu của bản cũ, chọn gói trong cùng màn hình và chạy **Kiểm tra dữ liệu**. Kiểm tra các liên kết, cảnh báo và metadata tài khoản trước khi xác nhận. Cấp lại tài khoản bằng màn hình **Quản lý tài khoản**. Các phiếu cũ được nhập dạng bản nháp để ký lại. Giao dịch cũ có ghi chú về số dư lịch sử chưa có trong nguồn.

## Kiểm tra và build

```sh
npm run typecheck
npm run lint
npm run test
npm run build
```

Jest và Supertest dùng MongoDB replica set tạm, với database và JWT test độc lập. Có thể đặt `MONGOMS_SYSTEM_BINARY` bằng đường dẫn tới `mongod` đã cài. Vitest và Testing Library kiểm tra bảng dao và hình học SVG trong React. Dùng `npm run format` để định dạng mã và tài liệu.

Build frontend xuất ra `frontend/dist`. Phục vụ thư mục đó bằng web server có SPA fallback. Build backend xuất ra `backend/dist`. Chạy `npm run start -w backend` với môi trường production và cấu hình TLS ở proxy. Chuyển tiếp cả REST API và kết nối WebSocket qua cùng proxy nếu triển khai chung origin.

## Tài liệu

- [Tiến độ và các bước đã xác minh](IMPLEMENTATION_STATUS.md)
- [Đối chiếu mã nguồn HTML](docs/source-analysis.md)
- [Quy tắc nghiệp vụ](docs/business-rules.md)
- [Use Case và vai trò](docs/use-cases.md)
- [Kiến trúc và luồng xử lý](docs/architecture.md)
- [Mô hình MongoDB](docs/database-design.md)
- [Ma trận phân quyền](docs/permissions.md)
- [API](docs/api-documentation.md)
- [Các sơ đồ UML](docs/uml.md)
