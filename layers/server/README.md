# NestJS Production Template (`nest_template`)

Template backend **NestJS** chuẩn Production-ready, tối ưu cho cả làm việc **Solo** lẫn **Team**. Chỉ cần clone repository, cấu hình `.env`, cài đặt dependencies và khởi chạy server ngay tại port `3000` cùng giao diện **Swagger UI** để kiểm thử API trực tiếp.

## Tech Stack

| Thành phần            | Công nghệ / Thư viện                                                            | Phiên bản (`package.json`)                                            |
| --------------------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Framework             | `@nestjs/core`, `@nestjs/common`, `@nestjs/platform-express`                    | `^12.0.1`                                                             |
| Ngôn ngữ & Build      | `typescript`, `@swc/cli`, `@swc/core`                                           | `^6.0.2` / `^0.8.2` / `^1.16.22`                                      |
| API Docs              | `@nestjs/swagger`, `swagger-ui-express`                                         | `^12.1.3` / `^5.0.1`                                                  |
| Config & Validation   | `@nestjs/config`, `zod`, `class-validator`, `class-transformer`                 | `^12.1.1` / `^4.6.7` / `^0.15.1` / `^0.5.1`                           |
| Security & Rate Limit | `helmet`, `@nestjs/throttler`                                                   | `^8.3.0` / `^6.8.0`                                                   |
| Logging & Telemetry   | `nestjs-pino`, `pino-http`, `pino-pretty`, `@nestjs/observe`                    | `^5.3.2` / `^11.0.0` / `^13.2.0` / `^0.3.0`                           |
| Quality & Git Hooks   | `eslint`, `typescript-eslint`, `prettier`, `husky`, `lint-staged`, `commitlint` | `^10.15.0` / `^8.74.0` / `^3.10.1` / `^9.1.7` / `^17.6.2` / `^21.2.4` |
| Testing               | `vitest`, `supertest`                                                           | `^4.1.2` / `^7.0.0`                                                   |

## Yêu cầu hệ thống

- **Node.js**: `22` (xem `.nvmrc`, khuyến nghị dùng `nvm use`)
- **npm**: `>= 10`

## Quick Start

```bash
git clone <repository-url>
cd nest_template
cp .env.example .env
npm install
npm run dev
```

Sau khi server khởi động:

- **Health Check:** `http://localhost:3000/api/health`
- **Swagger UI:** `http://localhost:3000/docs`
- **OpenAPI JSON:** `http://localhost:3000/docs-json`

## Biến môi trường (`.env`)

Toàn bộ biến môi trường được validate ngay lúc khởi động thông qua Zod tại `src/config/env.validation.ts`.

| Biến           | Mặc định                | Mô tả                                                                           |
| -------------- | ----------------------- | ------------------------------------------------------------------------------- |
| `NODE_ENV`     | `development`           | Môi trường chạy (`development`, `production`, `test`)                           |
| `PORT`         | `3000`                  | Cổng lắng nghe HTTP của server (`0.0.0.0`)                                      |
| `APP_URL`      | `http://localhost:3000` | URL gốc của ứng dụng (hiển thị log & cấu hình)                                  |
| `API_PREFIX`   | `api`                   | Tiền tố toàn cục cho các REST API endpoint                                      |
| `SWAGGER_PATH` | `docs`                  | Đường dẫn mount Swagger UI (JSON spec ở `/${SWAGGER_PATH}-json`)                |
| `CORS_ORIGIN`  | `*`                     | Origin cho phép CORS (`*` hoặc danh sách phân tách dấu phẩy)                    |
| `LOG_LEVEL`    | `debug`                 | Mức log của Pino (`fatal`, `error`, `warn`, `info`, `debug`, `trace`, `silent`) |

## Cấu trúc thư mục

```text
src/
├── common/
│   ├── filters/
│   │   └── http-exception.filter.ts    # Global Exception Filter chuẩn hóa JSON lỗi
│   ├── interceptors/
│   │   └── transform.interceptor.ts    # Chuẩn hóa response { success, data, message, timestamp }
│   └── swagger/
│       └── swagger.config.ts           # Cấu hình DocumentBuilder, BearerAuth & /docs
├── config/
│   └── env.validation.ts               # Validate .env bằng Zod (fail-fast)
├── modules/
│   ├── health/                         # Endpoint kiểm tra trạng thái service (GET /api/health)
│   └── example/                        # Module CRUD mẫu (controllers, services, dto, entities)
├── app.module.ts                       # Root module nạp Config, Logger, Throttler, Observe & Features
└── main.ts                             # Bootstrap app, Helmet, CORS, Pipes, Filters, Interceptors & Swagger
```

### Nguyên tắc phân chia layer

- `src/modules/<feature>/`: Mỗi tính năng là một module độc lập gồm `controllers/` (thin controller, định tuyến + Swagger decorators), `services/` (chứa toàn bộ business logic), `dto/` (`class-validator` + `@nestjs/swagger`), và `entities/`.
- `src/common/`: Thành phần dùng chung toàn hệ thống (filters, interceptors, swagger).
- `src/config/`: Nạp và kiểm tra cấu hình môi trường.

## NPM Scripts

| Lệnh                 | Mô tả                                                     |
| -------------------- | --------------------------------------------------------- |
| `npm run dev`        | Chạy server ở chế độ watch với SWC (`nest start --watch`) |
| `npm run build`      | Biên dịch project ra thư mục `dist/`                      |
| `npm run start`      | Chạy bản build production (`node dist/main`)              |
| `npm run type-check` | Kiểm tra kiểu dữ liệu TypeScript (`tsc --noEmit`)         |
| `npm run lint`       | Chạy ESLint v10 Flat Config và tự động sửa lỗi có thể fix |
| `npm run format`     | Format toàn bộ mã nguồn bằng Prettier                     |
| `npm test`           | Chạy unit tests với Vitest                                |
| `npm run test:e2e`   | Chạy end-to-end tests với Vitest                          |

## Quy ước Git Commit (Conventional Commits)

Repository sử dụng **Husky** + **commitlint** + **lint-staged**:

- `pre-commit`: Tự động chạy `npx lint-staged` (ESLint + Prettier) trên các file thay đổi.
- `commit-msg`: Ép chuẩn Conventional Commits:
  - `feat: ...` (tính năng mới)
  - `fix: ...` (sửa lỗi)
  - `refactor: ...` (tái cấu trúc code)
  - `docs: ...` (cập nhật tài liệu)
  - `chore: ...` (cấu hình, bảo trì)
