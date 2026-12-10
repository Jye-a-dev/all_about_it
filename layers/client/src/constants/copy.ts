/**
 * Centralized Universal Copy Module for AllAboutIT Client (:5000).
 * Positioned as a comprehensive introductory and practical IT/CS handbook
 * for beginners — clear, approachable, and free of internal jargon.
 */

export const APP_COPY = {
  brandName: "AllAboutIT",
  version: "v0.0.1",
  metadata: {
    title: "AllAboutIT | Cẩm nang Nhập môn & Thực hành IT/CNTT Toàn diện",
    description:
      "Cẩm nang học IT và Công nghệ Thông tin từ nền tảng đến thực hành kiến trúc hệ thống 7 tầng dành cho người mới bắt đầu.",
  },
  nav: {
    mainAriaLabel: "Điều hướng chính",
    mobileAriaLabel: "Điều hướng di động",
    openMenuLabel: "Mở menu điều hướng",
    closeMenuLabel: "Đóng menu điều hướng",
    switchToLight: "Chuyển sang giao diện sáng",
    switchToDark: "Chuyển sang giao diện tối",
    signIn: "Đăng nhập",
    signOut: "Đăng xuất",
    myPresets: "My Presets",
    adminConsole: "Bảng điều khiển Quản trị",
    loadingSession: "Đang tải phiên làm việc",
  },
  footer: {
    tagline: "Cẩm nang Nhập môn & Thực hành IT/CNTT cho người mới",
    topologyNote: "Gateway :80/443 · Web :5000 · API :3000",
    links: {
      architecture: "Kiến trúc",
      skillTree: "Skill Tree",
      calculator: "Calculator",
    },
  },
  minimalShell: {
    homeLink: "Về Trang chủ",
  },
} as const;

export const HERO_COPY = {
  badge: "v_0.0.1 • Cẩm nang Nhập môn & Thực hành IT Toàn diện",
  headline:
    "Từ nền tảng Công nghệ Thông tin đến tư duy thiết kế hệ thống hoàn chỉnh",
  subtitle:
    "AllAboutIT đồng hành cùng người mới bắt đầu học IT: khám phá bản đồ kiến thức từ gốc rễ, hiểu cách các tầng phần mềm phối hợp với nhau và tự tay ước lượng kiến trúc phù hợp cho dự án đầu tiên.",
  primaryCta: "Mở Architecture Calculator",
  secondaryCta: "Khám phá Skill Tree",
} as const;

export const ARCHITECTURE_MAP_COPY = {
  heading: "Sơ đồ Kiến trúc 7 Tầng Tương tác",
  subtitle:
    "Chọn từng tầng để hiểu vai trò cốt lõi, cổng kết nối chuẩn, phân vùng mạng và cách một ứng dụng IT hiện đại vận hành từ trình duyệt đến cơ sở dữ liệu.",
  selectorAriaLabel: "Chọn tầng trong kiến trúc 7 tầng",
  coreTechLabel: "Công nghệ lõi",
  networkZoneLabel: "Phân vùng mạng",
  dataFlowLabel: "Vai trò & Cách phối hợp dữ liệu",
  telemetryHeading: "Trạng thái vận hành thực tế (/api/health & /api/v1/registry)",
  refreshLabel: "Làm mới",
  retryLabel: "Thử lại",
  loadingAriaLabel: "Đang tải trạng thái hệ thống",
  defaultError: "Không thể tải trạng thái hệ thống từ Core API.",
  healthLabel: "API & Health",
  dbRedisLabel: "PostgreSQL / Redis",
  registryStacksLabel: "Active Registry Stacks",
  emptyRegistry: "Chưa đồng bộ (0)",
} as const;

export const CLI_QUICKSTART_COPY = {
  heading: "Bắt đầu nhanh với CLI",
  subtitle:
    "Chạy trực tiếp trên terminal cá nhân để khởi tạo khung dự án chuẩn và kiểm tra cấu hình cổng trước khi lập trình.",
  commands: [
    {
      id: "init",
      command: "npx allaboutit init",
      description:
        "Khởi tạo nhanh cấu trúc dự án đa tầng, file cấu hình Caddyfile, docker-compose và hướng dẫn chuẩn.",
    },
    {
      id: "doctor",
      command: "npx allaboutit doctor",
      description:
        "Kiểm tra tự động cổng kết nối, biến môi trường và tính sẵn sàng của môi trường làm việc.",
    },
  ],
} as const;

export const SKILL_TREE_COPY = {
  badge: "Cẩm nang IT & Lập trình · Lộ trình tự học",
  heading: "Cây Tri Thức & Kỹ Năng Tự Học",
  subtitle:
    "Khám phá lộ trình học IT tự do từ kiến thức nền tảng (Knowledge) đến ngôn ngữ lập trình (Programming Language). Bạn có thể đọc bất kỳ chủ đề nào và tự đánh dấu tiến độ theo nhịp độ riêng.",
  guestBannerTitle: "Chế độ xem tự do (Guest)",
  guestBannerSubtitle:
    "Đăng nhập GitHub để lưu tiến độ học tập cá nhân trên cây tri thức.",
  guestStatusBanner:
    "Chế độ chỉ đọc (GUEST). Đăng nhập để lưu tiến độ tự học cá nhân.",
  memberStatusPrefix: "Trạng thái: Đã mở khóa đánh dấu tiến độ tự học",
  signInButton: "Đăng nhập",
  signInGithubButton: "Đăng nhập GitHub",
  loadingAriaLabel: "Đang tải Skill Tree",
  loadErrorTitle: "Không thể tải cây kỹ năng",
  loadErrorFallback: "Không thể tải dữ liệu Skill Tree từ Core API.",
  retryLabel: "Retry",
  emptyTitle: "Chưa có dữ liệu Skill Tree trong hệ thống",
  emptyDescriptionPrefix: "Quản trị viên cần chạy đồng bộ 1 chiều từ Google Drive CMS (",
  emptyDescriptionSuffix: ") tại trang quản trị để nạp danh mục bài học.",
  filteredEmptyTitle: "Không tìm thấy chủ đề phù hợp với bộ lọc hiện tại",
  clearFiltersLabel: "Xóa bộ lọc",
  searchPlaceholder: "Tìm tên bài học, chủ đề...",
  searchAriaLabel: "Tìm kiếm kỹ năng",
  expandAllLabel: "Mở tất cả",
  collapseAllLabel: "Thu gọn",
  colorFilterLabel: "Nhãn màu:",
  clearColorLabel: "Xóa lọc màu",
  drawer: {
    closeAriaLabel: "Đóng chi tiết bài học",
    loadingAriaLabel: "Đang tải nội dung bài học",
    loadErrorFallback: "Không thể tải nội dung bài học từ server.",
    retryLabel: "Thử lại",
    relatedStacksTitle: "Công nghệ & Mẫu dự án liên quan",
    noRelatedStacks: "Chưa có công nghệ gợi ý khớp trực tiếp với bài học này.",
    openCalculatorLabel: "Mở Calculator",
    markDoneLabel: "Đánh dấu đã học",
    unmarkDoneLabel: "Đã hoàn thành (Bỏ đánh dấu)",
    guestSaveProgressLabel: "Đăng nhập GitHub để lưu tiến độ",
    emptyMarkdown: "Nội dung bài học đang được cập nhật.",
  },
} as const;

export const CALCULATOR_COPY = {
  badge: "Cẩm nang Thực hành · Chọn Tech Stack & Mô phỏng Hệ thống",
  heading: "Tính toán Kiến trúc 7 Tầng & Lưu Preset",
  subtitle:
    "Chọn quy mô dự án, kéo thả hoặc chọn công nghệ cho từng tầng để xem sơ đồ kết nối, cảnh báo chọn thừa phức tạp và xuất lệnh khởi tạo nhanh.",
  loadingAriaLabel: "Đang tải Calculator",
  loadErrorTitle: "Không thể tải dữ liệu Calculator",
  loadErrorFallback: "Không thể tải dữ liệu Calculator từ Core API.",
  retryLabel: "Retry",
  emptyTitle: "Chưa có dữ liệu TechStack hoặc Tổ hợp trong hệ thống",
  emptyDescriptionPrefix:
    "Quản trị viên cần chạy đồng bộ 1 chiều từ Google Sheets/Drive CMS (",
  emptyDescriptionSuffix: ") tại trang quản trị để nạp danh mục công nghệ.",
  configurator: {
    scaleHeading: "1. Bối cảnh & Quy mô dự án (Scale)",
    scaleSubtitle:
      "Chọn quy mô phù hợp với mục tiêu học tập hoặc sản phẩm để tránh thiết kế cồng kềnh không cần thiết.",
    compactBadge: "Chế độ Tinh gọn (<= 3 tầng)",
    fullBadge: "Chế độ Đầy đủ (7-Layer + AI)",
    recommendationPrefix: "Khuyến nghị",
    fieldLabel: "Lĩnh vực (Field)",
    fieldPlaceholder: "VD: Web, SaaS, AI...",
    domainLabel: "Miền nghiệp vụ (Domain)",
    domainPlaceholder: "VD: EdTech, FinTech, E-Commerce...",
    trafficLabel: "Mức tải dự kiến (Traffic Tier)",
    combosHeading: "Áp dụng nhanh Tổ hợp mẫu (Combinations)",
    applyComboLabel: "Áp dụng tổ hợp",
    slotsHeading: "2. Kéo thả hoặc Chọn TechStack theo Tầng",
    slotsSubtitle:
      "Kéo thẻ công nghệ vào khe tầng tương ứng hoặc chọn trực tiếp từ danh sách.",
    searchPlaceholder: "Tìm stack (Next.js, NestJS, FastAPI...)",
    searchAriaLabel: "Tìm kiếm TechStack",
    noStacksFound: "Không tìm thấy TechStack phù hợp.",
    selectedLabel: "Đang chọn",
    chooseLabel: "Chọn",
    selectPlaceholder: "-- Kéo thả hoặc chọn --",
  },
  topology: {
    heading: "Mô phỏng Kiến trúc 7 Tầng & Cổng Port",
    subtitle:
      "Mỗi tầng đảm nhiệm một vai trò rõ ràng và giao tiếp qua cổng cố định trong vùng mạng an toàn.",
    topologyTab: "Sơ đồ Tầng & Port",
    mermaidTab: "Mermaid (flowchart TD)",
    mermaidCodeLabel: "Mã sơ đồ Mermaid (flowchart TD)",
    copyMermaid: "Copy Mermaid",
    copied: "Copied!",
    unassignedSlot: "Chưa gán stack",
  },
  results: {
    heading: "Phân tích Tương thích & Ước lượng Hạ tầng",
    updatingLabel: "Đang cập nhật...",
    scoreLabel: "Điểm tương thích",
    errorTitle: "Không thể tính toán kiến trúc",
    errorFallback: "Không thể ước lượng kiến trúc.",
    loadingAriaLabel: "Đang tính toán kiến trúc",
    architecturePatternLabel: "Mô hình Kiến trúc Đề xuất",
    costLabel: "Chi phí Hạ tầng Dự kiến",
    perMonth: "/ tháng",
    containersHeading: "Danh sách Container & Cổng Port dự kiến",
    recommendedMissingLabel: "Stack gợi ý cho các tầng cốt lõi còn thiếu:",
  },
  blueprint: {
    cliHeading: "Lệnh khởi tạo CLI (allaboutit-cli)",
    envHeading: "Cấu hình .env.example (Locked Ports)",
    copyCli: "Copy CLI",
    copyEnv: "Copy .env",
    copied: "Copied!",
  },
  savePreset: {
    triggerLabel: "Lưu Preset",
    guestPrompt:
      "Đăng nhập GitHub để lưu Preset kiến trúc cá nhân vào PostgreSQL.",
    guestLoginLabel: "Đăng nhập GitHub",
    modalTitle: "Lưu Preset Kiến trúc",
    closeAriaLabel: "Đóng hộp thoại lưu Preset",
    titleLabel: "Tên Preset (2 – 120 ký tự)",
    titlePlaceholder: "VD: SaaS EdTech Modular Stack",
    titleLengthError: "Tên Preset phải từ 2 đến 120 ký tự.",
    emptyLayersError:
      "Vui lòng chọn ít nhất 1 TechStack vào khe tầng trước khi lưu Preset.",
    saveErrorFallback: "Không thể lưu Preset vào PostgreSQL.",
    cancelLabel: "Hủy",
    submitLabel: "Xác nhận lưu",
    submittingLabel: "Đang lưu...",
    closeLabel: "Đóng",
    viewPresetsLabel: "Xem My Presets",
  },
} as const;

export const PRESETS_COPY = {
  title: "My Presets",
  description:
    "Không gian lưu trữ và quản lý các cấu hình kiến trúc bạn đã thiết kế từ Architecture Calculator (yêu cầu tài khoản thành viên).",
  ctaLabel: "Thiết kế cấu hình mới tại Calculator",
} as const;

export const AUTH_MODAL_COPY = {
  eyebrow: "ALLABOUTIT AUTH",
  title: "Đăng nhập tài khoản",
  subtitle:
    "Lưu tiến độ học tập trên Skill Tree, quản lý cấu hình kiến trúc cá nhân và sử dụng trợ lý tra cứu.",
  closeAriaLabel: "Đóng hộp thoại đăng nhập",
  githubButton: "Tiếp tục với GitHub",
  googleButton: "Tiếp tục với Google",
  emailDivider: "Hoặc đăng nhập qua Email",
  emailLabel: "Địa chỉ Email",
  emailPlaceholder: "ban@example.com",
  invalidEmailError: "Vui lòng nhập địa chỉ email hợp lệ",
  sendOtpError: "Không thể gửi mã xác nhận. Vui lòng thử lại",
  sendOtpButton: "Gửi mã xác nhận 6 ký tự",
  otpSentPrefix: "Mã đã gửi tới",
  changeEmailButton: "Đổi email",
  otpLabel: "Mã xác nhận 6 ký tự",
  otpIncompleteError: "Vui lòng nhập đủ 6 ký tự xác nhận",
  otpInvalidError: "Mã xác nhận không hợp lệ hoặc đã hết hạn",
  verifyOtpButton: "Xác nhận & Đăng nhập",
  otpValidity: "Hiệu lực 10 phút",
  resendCode: "Gửi lại mã",
} as const;

export const ERROR_PAGES_COPY = {
  e401: {
    statusCode: "401",
    title: "Yêu cầu đăng nhập",
    description:
      "Phiên làm việc đã hết hạn hoặc khu vực này cần tài khoản thành viên để lưu dữ liệu cá nhân. Đăng nhập để tiếp tục.",
  },
  e403: {
    statusCode: "403",
    title: "Không đủ quyền truy cập",
    description:
      "Tài khoản hiện tại không có quyền mở khu vực quản trị hoặc chức năng này.",
    currentRoleLabel: "Vai trò hiện tại:",
    backHomeLabel: "Quay về Trang chủ",
  },
  e404: {
    title: "404 - Không tìm thấy trang",
    description:
      "Trang bạn đang tìm kiếm không tồn tại, đã được di chuyển hoặc đường dẫn chưa chính xác.",
    backHomeLabel: "Quay về Trang chủ",
  },
  e429: {
    statusCode: "429",
    title: "Chạm giới hạn tần suất",
    description:
      "Bạn đã gửi quá nhiều yêu cầu trong thời gian ngắn. Hệ thống tạm dừng xử lý để đảm bảo trải nghiệm ổn định.",
    retryAfterPrefix: "Thời gian chờ đề nghị:",
    retryAfterUnit: "giây",
    retrySoon: "Vui lòng thử lại sau ít phút",
    backHomeLabel: "Quay về Trang chủ",
  },
  e500: {
    statusCode: "500",
    title: "Sự cố hệ thống không mong muốn",
    descriptionFallback:
      "Không thể kết nối hoặc xử lý yêu cầu hiện tại. Bạn có thể thử tải lại trang hoặc quay về trang chủ.",
    retryLabel: "Thử lại",
    backHomeLabel: "Về Trang chủ",
  },
} as const;
