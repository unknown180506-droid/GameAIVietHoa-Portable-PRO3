# Game AI Việt Hóa Portable PRO 1.3.8 — GitHub Build & Release Hardening

## Mục tiêu

Hoàn thiện đường đi từ mã nguồn đến gói Windows Portable EXE thông qua GitHub Actions. Bản này không tuyên bố đã có EXE biên dịch trong ZIP Source + Build; EXE chỉ được tạo trên Windows runner của GitHub hoặc máy Windows có .NET 10 SDK.

## Thay đổi

- GitHub Actions dùng Windows runner, .NET 10 SDK và Node.js 22.
- Chạy kiểm tra cú pháp JavaScript, 133 smoke assertions offline và kiểm tra cấu hình build trước khi biên dịch.
- Publish launcher `win-x64`, self-contained, single-file.
- Kiểm tra chữ ký PE/MZ và kích thước EXE trước khi đóng gói.
- Đóng gói kèm `server.ps1`, giao diện web, ví dụ, tài liệu, manifest và SHA-256 của EXE.
- Mở ZIP sau khi tạo và xác nhận các thành phần bắt buộc thực sự tồn tại.
- Tạo `SHA256SUMS.txt` cho ZIP phát hành.
- `workflow_dispatch` tạo artifact có thời hạn lưu 30 ngày.
- Khi push tag `v*`, workflow tự tạo GitHub Release và đính kèm ZIP Windows x64 cùng checksum.
- Tách quyền `contents: write` vào job release; job build chỉ có quyền đọc source.

## Cách tạo bản phát hành qua GitHub

1. Đưa toàn bộ nội dung thư mục source vào repository, bao gồm `.github/workflows/`.
2. Chạy Actions → Build Windows Portable EXE → Run workflow để tạo artifact thử nghiệm.
3. Tải ZIP artifact, giải nén và kiểm tra trên Windows 10/11 x64 sạch.
4. Chỉ sau khi kiểm tra đạt, tạo tag `v1.3.8` và push tag để workflow tạo GitHub Release.
5. Người dùng tải ZIP ở mục Releases, xác minh SHA-256 rồi giải nén và chạy `GameAIVietHoa.exe`.

## Giới hạn chưa nghiệm thu

- Môi trường phát triển hiện tại không có Windows runner, PowerShell 5.1 hoặc .NET 10 SDK; vì vậy chưa thể xác nhận EXE thực tế đã build và chạy.
- GitHub Actions chỉ tự tạo Release sau khi repository nhận tag `v1.3.8`; không thể đẩy mã nguồn lên repository của người dùng nếu chưa được cấp quyền kết nối GitHub.
- EXE chưa được ký mã Authenticode; Windows SmartScreen có thể hiển thị cảnh báo với ứng dụng chưa có danh tính nhà phát hành.
- Cần kiểm thử cài đặt/chạy trên Windows 10/11 x64, quyền thư mục, cổng local 8765 và các phần mềm bảo mật trước khi phát hành rộng rãi.
