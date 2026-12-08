# Global Skill Constraints & Prohibitions

Danh mục các điều cấm tuyệt đối áp dụng bắt buộc trên toàn bộ thư viện `skills/`.

---

## 1. Zero Project Hardcoding (Cấm tuyệt đối hardcode đặc thù dự án)

1. **Cấm tên dự án riêng lẻ:** Tuyệt đối không đề cập hoặc quy định tên thương hiệu/dự án cụ thể (như `"TrustPassz"`, tên client cá nhân) bên trong chỉ dẫn skill dùng chung.
2. **Cấm dải màu sản phẩm cố định:** Không hardcode các mã màu hex hoặc tên token của một sản phẩm cá biệt (ví dụ gán cứng chỉ được dùng nền `Slate-950` hay nhấn `Emerald-500` cho mọi app). Mọi styling phải trích xuất động từ design system của repo đích.
3. **Cấm đường dẫn monorepo cá biệt:** Không giả định các đường dẫn thư mục chuyên biệt như `apps/cl_user`, `apps/mb_user`, `apps/cl_admin`, `packages/contracts`. Chỉ dùng các quy ước tiêu chuẩn (`src/`, `app/`, `components/`, `lib/`).
4. **Cấm domain nội bộ & URL cục bộ:** Không hardcode các domain staging, production hay internal network IP vào mã nguồn chung.

---

## 2. Security Red Lines (Lằn ranh đỏ về bảo mật)

1. **Tuyệt đối không lưu trữ Credential:**
   - Cấm chèn API keys, JWT secret keys, DB passwords, private keys, access tokens vào mã nguồn, file cấu hình, tài liệu tham khảo hoặc test mocks.
   - Mọi credential phải thông qua biến môi trường (`process.env`, `os.environ`) hoặc Secret Manager Vault.

2. **Cấm vô hiệu hóa hàng rào bảo vệ (No Bypass):**
   - Không được phép tắt hoặc hướng dẫn tắt AuthGuards, JWT verification middleware, Role-Based Access Control (RBAC), Attribute-Based Access Control (ABAC).
   - Không cho phép cấu hình CORS mở toàn bộ: `origin: "*"` đi kèm `credentials: true`.
   - Không tắt CSRF protection trên các endpoint nhận cookie xác thực có trạng thái (stateful session).

3. **Cấm giải pháp mã hóa lỗi thời & Nguy cơ Injection:**
   - Cấm sử dụng các hàm băm yếu (`MD5`, `SHA1`, plain `SHA256` không salt) để lưu trữ mật khẩu người dùng. Bắt buộc dùng `Argon2id`, `bcrypt`, hoặc `PBKDF2`.
   - Cấm sử dụng `eval()`, `new Function()`, `exec()` với chuỗi đầu vào không khử khuẩn.
   - Cấm nối chuỗi thủ công để tạo truy vấn SQL / NoSQL (chống SQL Injection); luôn dùng Parameterized Queries, Prepared Statements hoặc Typed ORM/ODM.
   - Cấm chèn HTML thô (`dangerouslySetInnerHTML`, `v-html`) mà không qua bộ lọc Sanitizer (chống XSS).

---

## 3. Zero Resource Bloat & Trigger Hijacking (Cấm phình to tài nguyên & xung đột)

1. **Cấm nhúng Git Repo & Test Suites cồng kềnh:**
   - Không sao chép nguyên vẹn kho lưu trữ git bên ngoài vào thư mục skill (không chứa `.git`, `.github`, `.gitattributes`, Dockerfile của bên thứ ba).
   - Không chứa các thư mục `tests/` đồ sộ, `worked/` examples hàng nghìn file, hoặc dependencies (`node_modules/`, `venv/`). Mọi skill phải giữ dung lượng tinh gọn tối đa.
2. **Cấm trùng lặp tài nguyên (Zero Asset Duplication):**
   - Không nhân bản các bộ schema lớn (như XML Schemas XSD, fonts, fixtures) qua nhiều thư mục riêng lẻ. Phải tập trung về thư mục dùng chung `skills/_shared/`.
3. **Cấm chiếm dụng từ khóa (Anti-Trigger Hijacking):**
   - Mỗi sub-skill phải định nghĩa phạm vi hẹp và chính xác trong `description`.
   - Không được khai báo từ khóa bao quát làm vô hiệu hóa khả năng kích hoạt của các skill chuyên biệt khác (ví dụ: `gsap-core` không được chiếm quyền kích hoạt của `gsap-react` khi người dùng hỏi về React).

---

## 4. Zero Destructive Operations (Cấm thao tác phá hủy ngầm)

1. **Không tự ý xóa file:** Tuyệt đối không thực thi các lệnh xóa tệp mã nguồn (`rm -rf`, `Remove-Item`) hoặc drop database/tables của dự án đích khi chưa có sự xác nhận của người dùng.
2. **Không ghi đè cấu hình âm thầm:** Khi chỉnh sửa file cấu hình cốt lõi (`tsconfig.json`, `package.json`, `.env`), phải bảo tồn toàn bộ các cấu hình hiện hữu, chỉ bổ sung hoặc cập nhật trường cần thiết.

---

## 5. Project-Specific Prohibitions (AllAboutIT v_0.0.1 Red Lines)
1. **Zero Quiz / Checkpoint Gate:** NEVER design, migrate, or generate code for `Quiz`, `Checkpoint Gate` (`SCR-04`, `DB-05`, `checkpoint_results`), scoring engines, or learning lock-gates.
2. **Zero Mentor / Collab / Classroom:** NEVER create `Mentor`, `Lecturer`, `Class`, `InviteCode`, `Team`, or multi-user workspace sharing. Strictly a Self-Serve individual platform.
3. **Zero Public Exposure of Internal/Data Ports:** NEVER map host `ports:` in `docker-compose*.yml` for PostgreSQL (`5432`), Redis (`6379`), Client (`5000`), Server (`3000`), or AI (`3100`). Only Caddy (`80`, `443`) binds host ports. Never attach `caddy` or `client` to `data_net`.
4. **Zero Hardcoded Ports, URLs, or Secrets:** All runtime configs must load from `.env` validated via schema (`Zod` / `Pydantic`). Never leak `LLM_API_KEY` or `GOOGLE_SERVICE_ACCOUNT_JSON` to `cl_user`, `cl_admin`, or `cli`.
5. **Zero Reverse Write to CMS:** NEVER write/update/delete data on Google Sheets `Framework` or Google Drive (`Knowledge`, `Programming_Language`). Sync is strictly 1-way `readonly`.
6. **Mandatory Framework-Template Cloning (No Manual Scaffolding):** NEVER scaffold or write stub/boilerplate code from scratch for `cl_user`, `cl_admin`, `server`, `ai`, or `cli`. Every app layer MUST be `git clone`d from its designated `*_Template` repository in the `Framework` table, strip its inner `.git` directory, and only edit integration wiring (`.env`, ports, business logic).
7. **Strict Task-Scope Discipline:** NEVER create database schemas, DB/Redis containers, or business logic ahead of its assigned task ID (e.g., no Prisma/PostgreSQL/Redis in `T-001`, which is strictly `T-002`+).
8. **Zero Auto-Seeding of Users or Dummy Data (`Cấm tự ý seed dữ liệu/user`):**
   - **NEVER** tự động seed tài khoản user giả, dữ liệu `tech_stacks`, `skill_nodes` hay `presets` mẫu khi khởi động server, chạy migration hoặc chạy script mặc định.
   - Dữ liệu hệ thống (`tech_stacks`, `skill_nodes`, `knowledge_chunks`) chỉ được nạp thông qua luồng đồng bộ chính thức 1 chiều từ Google Sheets/Drive (`POST /api/v1/admin/sync`).
   - Không tạo thêm các tài khoản test rác (`manual_admin`, `manual_tester`, `test_user_*`, `seed_*`) trong PostgreSQL.
9. **Single-Admin Test Account Policy (`Quy ước kiểm thử 1 tài khoản Admin duy nhất`):**
   - Mọi kịch bản kiểm thử tích hợp (Integration/E2E) hoặc manual test trên Database thật chỉ được sử dụng **1 tài khoản Admin cố định duy nhất** của hệ thống (xác định qua biến môi trường `TEST_ADMIN_GITHUB_ID`, mặc định khớp với tài khoản Admin chính duy nhất trong bảng `users`).
   - Nếu bài test cần kiểm tra phân quyền từ chối (`401 Unauthorized` / `403 Forbidden`), phải kiểm thử bằng **token rỗng/không hợp lệ** hoặc **mock unit test** trên Guard, tuyệt đối không insert thêm user `MEMBER` hay `ADMIN` phụ vào PostgreSQL thật.
   - Mọi bản ghi nghiệp vụ phát sinh trong quá trình test (`sync_logs`, `knowledge_chunks`, `registry_snapshots` tạm) phải được dọn sạch (rollback/cleanup) ngay sau khi test kết thúc, chỉ giữ lại nguyên vẹn **1 tài khoản Admin duy nhất**.

