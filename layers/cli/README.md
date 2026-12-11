# Hướng dẫn sử dụng `@allaboutit/cli` (`v_0.0.1`)

`@allaboutit/cli` là công cụ dòng lệnh chính thức của nền tảng **AllAboutIT**, hỗ trợ khởi tạo và ghép nối kiến trúc đa tầng (`client`, `server`, `ai`, `cli`), đồng bộ biến môi trường theo bảng Port chuẩn, quản lý cache Registry offline và kiểm toán bảo mật/hạ tầng trước khi chạy hoặc deploy.

---

## 1. Cài đặt & Chạy nhanh

### Chạy trực tiếp không cần cài global

```bash
# Chạy qua alias create-allaboutit (tự động điều hướng vào luồng init)
npx create-allaboutit@latest my-app

# Hoặc chạy qua pnpm dlx
pnpm dlx @allaboutit/cli@latest init my-app
```

### Cài đặt global

```bash
# Dùng npm
npm install -g @allaboutit/cli

# Hoặc dùng pnpm
pnpm add -g @allaboutit/cli
```

### Cài đặt & Setup trên Windows CMD (`cmd.exe`)

> **Lưu ý:** Trước khi package được publish lên `registry.npmjs.org`, lệnh `npx create-allaboutit@latest` sẽ báo lỗi `E404`. Khi chạy ở môi trường local từ mã nguồn, hãy dùng `npm link` hoặc `node dist\index.js` theo các bước dưới đây:

```bat
:: 1. Build và link CLI local từ monorepo AllAboutIT (tạo cả lệnh allaboutit & create-allaboutit)
cd /d d:\Code\all_about_it
npm --prefix layers\cli install
npm --prefix layers\cli run build
npm --prefix layers\cli link

:: 2. Kiểm tra CLI đã sẵn sàng (chạy từ bất kỳ thư mục nào)
allaboutit -v
allaboutit --help

:: 3. Khởi tạo dự án mới bằng alias local (không dùng npx)
create-allaboutit my-app
:: Hoặc:
allaboutit init my-app
```

**Chạy trực tiếp không cần `npm link`:**

```bat
node d:\Code\all_about_it\layers\cli\dist\index.js init my-app
```

**Sau khi package đã publish lên npm:**

```bat
npx create-allaboutit@latest my-app
:: Hoặc cài global:
npm install -g @allaboutit/cli
pnpm add -g @allaboutit/cli
```

### Build & Link từ mã nguồn monorepo (pnpm)

```bash
pnpm --filter @allaboutit/cli build
pnpm --filter @allaboutit/cli link --global
allaboutit -v
```

---

## 2. Quy ước Global Flags & Exit Codes

### Global Flags (áp dụng cho mọi lệnh)

| Flag | Mô tả | Mặc định |
| --- | --- | --- |
| `-v, --version` | Hiển thị phiên bản CLI | - |
| `-h, --help` | Hiển thị hướng dẫn sử dụng | - |
| `--api-url <url>` | Ghi đè URL của Core API / Edge Gateway | `http://localhost` |
| `--json` | Xuất duy nhất 1 JSON object `{ success, data, error? }` ra `stdout` | `false` |
| `-y, --yes` | Tự động xác nhận các câu hỏi tương tác | `false` |
| `--no-input` | Tắt hoàn toàn prompt tương tác (phù hợp CI/CD) | `false` |
| `--verbose` | Bật log debug chi tiết ra `stderr` | `false` |
| `-q, --quiet` | Ẩn các thông báo thông thường | `false` |

### Mã thoát (Exit Codes)

- `0`: Thực thi thành công (hoặc hiển thị `--help` / `-v`).
- `1`: Lỗi nghiệp vụ, lỗi API, lỗi kiểm tra SHA-256, hoặc `doctor` / `env sync --check` phát hiện vi phạm.
- `2`: Sai cú pháp lệnh, thiếu tham số hoặc dữ liệu đầu vào không hợp lệ (Zod / Commander).
- `130`: Người dùng hủy thao tác (`Ctrl+C` / `SIGINT`).

---

## 3. Chi tiết các lệnh (`v_0.0.1`)

### 3.1. Đăng nhập & Quản lý phiên (`allaboutit login`)

Lưu thông tin phiên tại `~/.allaboutit/auth.json` với quyền bảo mật `0o600` (thư mục `0o700`).

```bash
# Đăng nhập bằng GitHub Device Flow (hiển thị mã xác thực và link mở trình duyệt)
allaboutit login

# Đăng nhập nhanh bằng JWT có sẵn (dùng cho CI hoặc headless)
allaboutit login --token "<JWT_TOKEN>"

# Kiểm tra trạng thái đăng nhập hiện tại (token luôn được che mờ)
allaboutit login --status

# Đăng xuất và xóa file auth.json cục bộ
allaboutit login --logout
```

### 3.2. Khởi tạo dự án đa tầng (`allaboutit init`)

Tải template từ Registry (hoặc `~/.allaboutit/cache.json` khi offline), xác thực SHA-256, xóa `.git` gốc của template và tự động sinh `gateway/Caddyfile`, `docker-compose.yml`, `.env.example`, `AGENTS.md`.

```bash
# Chạy wizard tương tác chọn scale & các tầng
allaboutit init my-app

# Khởi tạo không tương tác với scale và danh sách stack cụ thể
allaboutit init my-app --scale Startup --stack nextjs-16,nestjs-11 --yes

# Khởi tạo từ Preset đã lưu trên hệ thống (yêu cầu đã login)
allaboutit init my-app --preset <preset-uuid> --yes

# Cho phép ghi đè thư mục không rỗng và bỏ qua git init
allaboutit init my-app --force --no-git
```

### 3.3. Thêm tầng mới vào dự án (`allaboutit add`)

Thêm tầng `client`, `server`, `ai` hoặc `cli` vào workspace hiện tại và tự động cập nhật nối tiếp `gateway/Caddyfile`, `docker-compose.yml`, `.env.example`, `AGENTS.md`.

```bash
# Chọn framework tương tác cho tầng ai
allaboutit add ai

# Chỉ định thẳng framework slug
allaboutit add server nestjs-11

# Ghi đè thư mục layers/<layer> nếu đã tồn tại
allaboutit add client nextjs-16 --force --yes
```

### 3.4. Đồng bộ & Kiểm tra biến môi trường (`allaboutit env sync`)

Quét root và `layers/*`, hợp nhất `.env` từ `.env.example`, giữ nguyên secret đã cấu hình, khóa cứng bảng Port chuẩn (`5000`, `3000`, `3100`, `5432`, `6379`), chặn reserved ports (`7000`, `8000`, `9000`) và tự động nối dây `CORS_ALLOWED_ORIGINS`, `SERVER_INTERNAL_URL`, `AI_SERVICE_URL`.

```bash
# Đồng bộ .env tại thư mục hiện tại (bảo toàn secret cũ)
allaboutit env sync

# Xem trước các thay đổi sẽ áp dụng mà không ghi xuống đĩa (secret được che mờ)
allaboutit env sync --dry-run

# Kiểm tra thiếu biến hoặc sai Port trong CI (exit code 1 nếu có lỗi)
allaboutit env sync --check

# Ghi đè lại giá trị không rỗng theo .env.example tại thư mục chỉ định
allaboutit env sync --dir ./my-app --force
```

### 3.5. Kiểm toán bảo mật & hạ tầng (`allaboutit doctor`)

Kiểm tra 4 nhóm: ngữ cảnh `AGENTS.md`, Port Matrix & `data_net` (`internal: true`) & Caddy `flush_interval -1`, quét hardcode URL/secret leak/XSS, và `.gitignore` / nested `.git`.

```bash
# Chạy kiểm toán trên thư mục hiện tại
allaboutit doctor

# Tự động sửa các lỗi đủ điều kiện (xóa nested .git, siết quyền 0600 cho auth.json)
allaboutit doctor --fix

# Chế độ nghiêm ngặt: coi cảnh báo (warning) là lỗi (exit code 1)
allaboutit doctor --strict --json
```

### 3.6. Đồng bộ Registry Cache (`allaboutit registry sync`)

Đồng bộ danh sách template từ `GET /api/v1/registry` dùng ETag (`If-None-Match`) và tự động fallback về cache cục bộ khi mất mạng.

```bash
# Kiểm tra cập nhật registry qua ETag (trả 304 Not Modified nếu chưa đổi)
allaboutit registry sync

# Bỏ qua ETag, ép tải lại toàn bộ registry mới nhất
allaboutit registry sync --force --json
```

---

## 4. Biến môi trường cấu hình CLI

Có thể cấu hình qua biến môi trường hệ điều hành hoặc file `.env`:

**Thiết lập nhanh trên Windows CMD (`cmd.exe`):**

```bat
:: Tạm thời trong phiên CMD hiện tại
set ALLABOUTIT_API_URL=http://localhost
set ALLABOUTIT_WEB_URL=http://localhost:5000
set ALLABOUTIT_HOME=%USERPROFILE%\.allaboutit
set ALLABOUTIT_CACHE_DIR=%USERPROFILE%\.allaboutit

:: Lưu cố định cho user Windows (mở lại CMD mới để có hiệu lực)
setx ALLABOUTIT_API_URL "http://localhost"
setx ALLABOUTIT_WEB_URL "http://localhost:5000"
```

| Biến | Mô tả | Mặc định |
| --- | --- | --- |
| `ALLABOUTIT_API_URL` | Base URL của Core API / Edge Gateway (bị ghi đè bởi `--api-url`) | `http://localhost` |
| `ALLABOUTIT_WEB_URL` | URL của Web Portal | `http://localhost:5000` |
| `ALLABOUTIT_HOME` | Thư mục lưu `auth.json` | `~/.allaboutit` |
| `ALLABOUTIT_CACHE_DIR` | Thư mục lưu `cache.json` | `${ALLABOUTIT_HOME}` |

---

## 5. Vận hành Docker, Dọn Cache & Gỡ cài đặt

### Dừng hệ thống Docker Compose đã khởi tạo

```bash
# Dừng các container đang chạy
docker compose down

# Dừng container, xóa volumes và orphan containers
docker compose down -v --remove-orphans
```

### Xóa session đăng nhập và cache cục bộ

**Windows CMD (`cmd.exe`):**

```bat
rmdir /s /q "%USERPROFILE%\.allaboutit"
```

**Windows (PowerShell):**

```powershell
Remove-Item -Recurse -Force "$env:USERPROFILE\.allaboutit"
```

**macOS / Linux:**

```bash
rm -rf ~/.allaboutit
```

### Gỡ cài đặt CLI

```bash
# Nếu cài qua npm
npm uninstall -g @allaboutit/cli
npx clear-npx-cache

# Nếu cài qua pnpm hoặc link từ monorepo
pnpm remove -g @allaboutit/cli
pnpm unlink --global @allaboutit/cli
pnpm store prune
```
