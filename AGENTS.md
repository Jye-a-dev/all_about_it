# Agent Discovery & Governance Protocol

Tất cả AI Coding Agents (Claude, Cursor, Copilot, Windsurf, Cline, Codex) khi khởi tạo ngữ cảnh trong workspace này **BẮT BUỘC** tuân thủ giao thức sau trước khi thực hiện bất kỳ tác vụ nào.

## 1. Giao thức Nạp quy chuẩn & Chỉ mục (Mandatory Init Phase)
Trước khi phân tích, chỉnh sửa mã hoặc đưa ra tư vấn, Agent bắt buộc đọc và kế thừa 3 tệp cấu hình cốt lõi theo thứ tự ưu tiên:

1. **Ràng buộc tối thượng:** [`.agents/.skills/contraint.md`](.agents/.skills/contraint.md)
   - Cấm tuyệt đối: Hardcode thông tin dự án riêng lẻ, lưu trữ credential, hạ rào bảo mật, thao tác xóa phá hủy dữ liệu.
2. **Mục tiêu kiến trúc:** [`.agents/.skills/target.md`](.agents/.skills/target.md)
   - Bắt buộc thực thi *Project Auto-Discovery Protocol*: Khảo sát manifest, topology và design tokens của dự án hiện hành trước khi sinh mã.
3. **Chỉ mục định tuyến kỹ năng:** [`.agents/skills/llms.txt`](.agents/skills/llms.txt)
   - Quét bảng chỉ mục kỹ năng (*Single-Pass Scan*) để nạp đúng `.agents/skills/<skill-name>/SKILL.md` theo yêu cầu của người dùng.

## 2. Quy tắc kích hoạt kỹ năng nhanh (Core Routing)
*(Đối với các chuyên ngành khác như Tài liệu Office, MCP, Testing, Data..., tra cứu trực tiếp trong `.agents/skills/llms.txt`)*

- **UI Styling & Design:**
  - Khởi tạo thẩm mỹ, typography độc bản từ đầu: nạp `.agents/skills/frontend-design/SKILL.md`.
  - Kỹ nghệ component, design tokens, WCAG AA, responsive: nạp `.agents/skills/ui-skills/SKILL.md`.
  - Dọn dẹp giao diện AI-generated (purple gradients, badge cliché): nạp `.agents/skills/unslop/SKILL.md`.
- **Hoạt ảnh GSAP:**
  - Dự án React / Next.js: bắt buộc dùng `.agents/skills/gsap-react/SKILL.md` (cấm dùng `gsap-core`).
  - Dự án Vue / Nuxt / Svelte: bắt buộc dùng `.agents/skills/gsap-frameworks/SKILL.md`.
  - Vanilla JS hoặc SVG thuần: dùng `.agents/skills/gsap-core/SKILL.md`.
- **Kỹ nghệ phần mềm & Kiến trúc:**
  - TDD, Clean Architecture, Refactoring, giới hạn 400 dòng/file: nạp `.agents/skills/coding-skills/SKILL.md`.
- **Bảo mật & Phân quyền:**
  - JWT, OAuth2, RBAC, AuthGuards, OWASP Top 10: nạp `.agents/skills/security-auth/SKILL.md`.
- **AllAboutIT v_0.0.1 Core Rules:**
  - Hạ tầng 7 tầng, port khóa cứng, Docker/Caddy & `allaboutit-cli`: nạp `.agents/skills/allaboutit-arch-ports/SKILL.md`.
  - Giới hạn nghiệp vụ (Zero Quiz/Mentor), 4-Role RBAC & `owner_id`: nạp `.agents/skills/allaboutit-domain-rbac/SKILL.md`.
  - Đồng bộ 1 chiều Google Sheets/Drive & Lean RAG Copilot: nạp `.agents/skills/allaboutit-cms-rag/SKILL.md`.

## 3. Project-Specific Prohibitions (Red Lines)
1. **Zero Auto-Seeding of Users or Dummy Data (`Cấm tự ý seed dữ liệu/user`):**
   - **NEVER** tự động seed tài khoản user giả, dữ liệu `tech_stacks`, `skill_nodes` hay `presets` mẫu khi khởi động server, chạy migration hoặc chạy script mặc định.
   - Dữ liệu hệ thống (`tech_stacks`, `skill_nodes`, `knowledge_chunks`) chỉ được nạp thông qua luồng đồng bộ chính thức 1 chiều từ Google Sheets/Drive (`POST /api/v1/admin/sync`).
   - Không tạo thêm các tài khoản test rác (`manual_admin`, `manual_tester`, `test_user_*`, `seed_*`) trong PostgreSQL.
2. **Single-Admin Test Account Policy (`Quy ước kiểm thử 1 tài khoản Admin duy nhất`):**
   - Mọi kịch bản kiểm thử tích hợp (Integration/E2E) hoặc manual test trên Database thật chỉ được sử dụng **1 tài khoản Admin cố định duy nhất** của hệ thống (xác định qua biến môi trường `TEST_ADMIN_GITHUB_ID`, mặc định khớp với tài khoản Admin chính duy nhất trong bảng `users`).
   - Nếu bài test cần kiểm tra phân quyền từ chối (`401 Unauthorized` / `403 Forbidden`), phải kiểm thử bằng **token rỗng/không hợp lệ** hoặc **mock unit test** trên Guard, tuyệt đối không insert thêm user `MEMBER` hay `ADMIN` phụ vào PostgreSQL thật.
   - Mọi bản ghi nghiệp vụ phát sinh trong quá trình test (`sync_logs`, `knowledge_chunks`, `registry_snapshots` tạm) phải được dọn sạch (rollback/cleanup) ngay sau khi test kết thúc, chỉ giữ lại nguyên vẹn **1 tài khoản Admin duy nhất**.

## 4. Thứ tự ưu tiên giải quyết xung đột
`.agents/.skills/contraint.md` > `.agents/.skills/target.md` > `AGENTS.md` (hoặc `.agents/rules/skills-discovery.md`) > `.agents/skills/<skill-name>/SKILL.md`
