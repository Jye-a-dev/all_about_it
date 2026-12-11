# commandercli

Template CLI Node.js/TypeScript chuẩn production sử dụng **Commander.js** (ESM, Node 22+, strict TypeScript, Zod validation, Vitest).

## Phiên bản thư viện đã cài đặt

| Gói | Phiên bản (`package.json`) | Vai trò |
| --- | --- | --- |
| `commander` | `^15.1.0` | Định nghĩa command, option, argument, hook |
| `zod` | `^4.6.7` | Validate biến môi trường, config và input |
| `dotenv` | `^18.0.10` | Nạp biến môi trường từ `.env` |
| `picocolors` | `^1.1.1` | Tô màu terminal (hỗ trợ `NO_COLOR=1`) |
| `typescript` | `^6.0.3` | Type-check nghiêm ngặt (`strict`, `noUncheckedIndexedAccess`) |
| `tsup` | `^9.0.0` | Bundle ESM + `.d.ts` + shebang |
| `tsx` | `^4.23.15` | Chạy TypeScript trực tiếp khi dev |
| `vitest` | `^5.1.2` | Kiểm thử tích hợp CLI trên `dist/main.js` |
| `eslint` / `typescript-eslint` | `^10.16.0` / `^8.75.0` | Lint với ESLint flat config |
| `prettier` | `^3.10.2` | Format code thống nhất |
| `husky` / `lint-staged` / `@commitlint/cli` | `^9.1.7` / `^17.7.0` / `^21.3.0` | Git hooks & Conventional Commits |

## Quick Start

```bash
npm install
npm run build
npm link
commandercli --help
```

Hoặc chạy trực tiếp trong lúc phát triển không cần build:

```bash
npm run dev -- example demo --count 3 --yes
```

## Commands & Global Flags

### Global Flags

| Flag | Mô tả | Mặc định |
| --- | --- | --- |
| `--json` | Xuất dữ liệu JSON chuẩn ra `stdout` | `false` |
| `-y, --yes` | Tự động xác nhận các prompt tương tác | `false` |
| `--no-input` | Tắt hoàn toàn prompt tương tác | `false` |
| `-v, --verbose` | In log debug ra `stderr` | `false` |
| `-q, --quiet` | Ẩn thông báo thông thường | `false` |
| `-c, --config <path>` | Đường dẫn file cấu hình JSON cục bộ | Tự tìm `.commanderclirc.json` / `config.json` |
| `-V, --version` | Hiển thị version đọc động từ `package.json` | - |
| `-h, --help` | Hiển thị hướng dẫn | - |

### Commands

| Command | Tham số / Option | Mô tả |
| --- | --- | --- |
| `example [target]` | `-c, --count <number>`, `--dry-run` | Chạy command mẫu có validate Zod và hỗ trợ `--json` |
| `completion <shell>` | `bash \| zsh \| fish \| powershell` | Sinh script auto-completion cho shell |

## Ví dụ sử dụng

```bash
# Xuất JSON và lọc bằng jq
commandercli example demo --count 3 --json | jq '.items'

# Tắt màu ANSI theo chuẩn POSIX
NO_COLOR=1 commandercli example plain --yes

# Sinh completion cho PowerShell hoặc Bash
commandercli completion powershell
commandercli completion bash > ~/.local/share/bash-completion/completions/commandercli
```

## Biến môi trường & Thứ tự ưu tiên cấu hình

Thứ tự ưu tiên (từ cao xuống thấp):

| Mức ưu tiên | Nguồn | Ghi chú |
| --- | --- | --- |
| 1 (Cao nhất) | CLI Flags | Truyền trực tiếp qua dòng lệnh |
| 2 | OS Environment / `.env` | `APP_ENV`, `LOG_LEVEL`, `API_BASE_URL` |
| 3 | Local Config File | File từ `--config`, `.commanderclirc.json` hoặc `config.json` |
| 4 (Thấp nhất) | Zod Defaults | `development`, `info`, `http://localhost:3000/api` |

File `.env.example`:

```env
APP_ENV=development
LOG_LEVEL=info
API_BASE_URL=http://localhost:3000/api
```

## Cấu trúc thư mục

```text
commander_template/
├── .github/
│   └── pull_request_template.md
├── .husky/
│   ├── commit-msg
│   └── pre-commit
├── .vscode/
│   ├── extensions.json
│   └── settings.json
├── src/
│   ├── commands/
│   │   ├── completion/
│   │   │   ├── command.ts
│   │   │   ├── schemas.ts
│   │   │   └── services.ts
│   │   └── example/
│   │       ├── command.ts
│   │       ├── schemas.ts
│   │       └── services.ts
│   ├── config/
│   │   └── env.ts
│   ├── lib/
│   │   ├── config-loader.ts
│   │   ├── fs.ts
│   │   ├── printer.ts
│   │   └── prompt.ts
│   └── main.ts
├── tests/
│   └── cli.test.ts
├── AGENTS.md
├── CLAUDE.md
├── commitlint.config.js
├── eslint.config.js
├── package.json
├── tsconfig.json
└── tsup.config.ts
```

## Scripts

| Script | Lệnh | Mô tả |
| --- | --- | --- |
| `dev` | `tsx src/main.ts` | Chạy CLI trực tiếp ở chế độ dev |
| `build` | `tsup` | Build ESM bundle ra `dist/main.js` |
| `start` | `node dist/main.js` | Chạy bản build production |
| `type-check` | `tsc --noEmit` | Kiểm tra kiểu TypeScript |
| `lint` | `eslint .` | Kiểm tra lint toàn bộ project |
| `format` | `prettier --write .` | Format toàn bộ mã nguồn |
| `test` | `vitest run` | Chạy bộ test Vitest |

## Conventional Commits

Dự án sử dụng `@commitlint/config-conventional` qua Husky hook `commit-msg`:

- `feat: add export subcommand`
- `fix: handle missing config file exit code`
- `docs: update README examples`
- `refactor: extract config loader helper`
- `test: add completion command assertions`
- `chore: update dependencies`
