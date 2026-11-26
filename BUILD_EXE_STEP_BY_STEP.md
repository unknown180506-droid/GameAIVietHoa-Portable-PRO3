# Hướng dẫn tạo GameAIVietHoa.exe bằng GitHub Actions

## Trước khi bắt đầu

- Có tài khoản GitHub.
- Tải và giải nén `GameAIVietHoa_Portable_PRO_v1.3.8_Source_and_Build.zip`.
- Không cần cài .NET, Python hoặc Node.js trên máy cá nhân để build bằng GitHub.
- ZIP Source + Build chưa chứa EXE. GitHub sẽ biên dịch EXE trên Windows runner.

## A. Tạo repository và tải source

1. Trên GitHub, tạo repository mới, ví dụ `GameAIVietHoa-Portable-PRO`. Chọn Private nếu muốn giữ mã nguồn riêng.
2. Mở ZIP Source + Build và giải nén.
3. Mở repository trên GitHub → **Add file → Upload files**.
4. Kéo toàn bộ nội dung bên trong thư mục `GameAIVietHoa_Portable_PRO_v1.3.8` vào trang upload. Phải bao gồm `.github`, `Launcher`, `Examples`, `www`, `tests` và các file `.ps1`, `.bat`, `.md`, `.txt`.
5. Kiểm tra trên trang upload có đường dẫn `.github/workflows/build-windows-portable.yml`. Nếu không thấy, bạn đã bỏ sót thư mục ẩn `.github`.
6. Nhấn **Commit changes**.

## B. Chạy build thử nghiệm

1. Mở tab **Actions** trong repository.
2. Nếu GitHub yêu cầu xác nhận, chọn **I understand my workflows, go ahead and enable them**.
3. Chọn workflow **Build Windows Portable EXE**.
4. Nhấn **Run workflow → Run workflow**.
5. Chờ job **Build and verify Windows x64 package** chạy xong màu xanh.
6. Mở lần chạy vừa hoàn tất, tìm mục **Artifacts**.
7. Tải `GameAIVietHoa-Portable-PRO-1.3.8-win-x64` về máy. Artifact có ZIP Portable và `SHA256SUMS.txt`.
8. Giải nén ZIP, xác nhận có `GameAIVietHoa.exe`, `server.ps1`, thư mục `www` và `BUILD_MANIFEST.txt`.
9. Chạy thử trên Windows 10/11 x64. Không phát hành rộng rãi trước khi kiểm tra khởi động, dừng launcher, quét file và dịch thử một dự án nhỏ.

## C. Tạo GitHub Release tự động

Chỉ làm sau khi artifact build thử nghiệm đã được kiểm tra trên Windows.

Nếu upload source qua giao diện web và repository chưa có commit/tag nào khác:

1. Mở trang repository → **Releases → Draft a new release**.
2. Chọn **Choose a tag**, nhập `v1.3.8`, chọn tạo tag mới từ branch đã chứa source.
3. Đặt release title `Game AI Việt Hóa Portable PRO 1.3.8`.
4. Có thể để GitHub Actions tạo release tự động bằng cách push tag từ Git. Nếu dùng giao diện web, không cần tạo release thủ công trước; workflow sẽ tạo release sau khi tag được push.

Cách dùng Git trên máy đã cài Git:

```bash
git clone https://github.com/<YOUR_ACCOUNT>/<YOUR_REPOSITORY>.git
cd <YOUR_REPOSITORY>
git tag v1.3.8
git push origin v1.3.8
```

Sau khi tag được push, workflow chạy build và job **Publish GitHub Release** tự đính kèm ZIP cùng checksum vào Releases. Nếu tag đã tồn tại, không tạo lại tag; cập nhật source bằng một phiên bản/tag mới.

## D. Build trực tiếp trên Windows (không dùng GitHub)

1. Cài .NET 10 SDK x64 từ https://dotnet.microsoft.com/download/dotnet/10.0 .
2. Giải nén toàn bộ source trên Windows 10/11 x64.
3. Nhấn đúp `BUILD_PORTABLE_EXE.bat`.
4. Script chạy `dotnet publish` self-contained single-file và tạo ZIP qua `BUILD_PORTABLE_PACKAGE.ps1`.
5. Kết quả: `GameAIVietHoa_Portable_PRO_v1.3.8_win-x64.zip`.

## E. Xác minh checksum

PowerShell:

```powershell
(Get-FileHash .\GameAIVietHoa_Portable_PRO_v1.3.8_win-x64.zip -Algorithm SHA256).Hash
Get-Content .\SHA256SUMS.txt
```

Hai giá trị phải khớp (không phân biệt chữ hoa/thường).

## F. Nếu workflow lỗi

- **Workflow không xuất hiện:** kiểm tra file có nằm đúng `.github/workflows/build-windows-portable.yml` và đã commit chưa.
- **Actions bị tắt:** vào Settings → Actions → General, cho phép Actions theo chính sách repository.
- **dotnet publish lỗi:** xem step `Set up .NET 10 SDK` và `Publish self-contained single-file launcher`.
- **Thiếu file khi đóng gói:** xem step `Assemble Portable ZIP`; không bỏ qua lỗi.
- **Không có Release:** tag phải bắt đầu bằng `v`, ví dụ `v1.3.8`; job release chỉ chạy cho tag.
- **Release permission denied:** kiểm tra repository policy cho phép workflow tạo release; job release cần `contents: write`.
- Chỉ tải artifact/release khi toàn bộ job build thành công.

## Ghi chú phát hành

- EXE hiện chưa được ký Authenticode; Windows SmartScreen có thể cảnh báo Unknown Publisher.
- Bản build nhắm Windows x64; chưa tạo bản ARM64.
- Người dùng cuối không cần Python, Node.js hoặc .NET runtime. Windows PowerShell 5.1 có sẵn trong Windows 10/11.
- Nếu dùng Ollama, cần cài Ollama và model local riêng. Nếu dùng AI cloud, cần API key và tài khoản có quota/billing phù hợp.
- Không đưa API key vào GitHub repository, workflow variables, source code hoặc issue công khai.
