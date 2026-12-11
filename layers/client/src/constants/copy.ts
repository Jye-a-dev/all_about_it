/**
 * Centralized Universal Copy Module for AllAboutIT Client.
 * Positioned as a comprehensive introductory and practical IT/CS handbook
 * for beginners — clear, approachable, and free of internal jargon.
 */

export const APP_COPY = {
  brandName: "AllAboutIT",
  version: "v0.0.1",
  metadata: {
    title: "AllAboutIT | Cẩm nang Nhập môn & Thực hành IT/CNTT Toàn diện",
    description:
      "Cẩm nang học IT và Công nghệ Thông tin từ nền tảng đến thực hành xây dựng dự án dành cho người mới bắt đầu.",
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
    myWorkspace: "Tổng quan",
    myPresets: "Dự án của tôi",
    settings: "Cài đặt",
    contribute: "Đóng góp nội dung",
    adminConsole: "Quản trị hệ thống",
    loadingSession: "Đang tải phiên làm việc",
  },
  footer: {
    tagline:
      "Cẩm nang nhập môn & thực hành Công nghệ Thông tin dành cho người mới bắt đầu.",
    exploreHeading: "Khám phá",
    resourcesHeading: "Tài nguyên",
    links: {
      architecture: "Tổng quan",
      skillTree: "Ngôn ngữ lập trình",
      framework: "Framework",
      calculator: "Gợi ý công nghệ",
      workspace: "Không gian của tôi",
      presets: "Dự án của tôi",
      guide: "Hướng dẫn sử dụng",
      github: "Mã nguồn GitHub",
    },
  },
  minimalShell: {
    homeLink: "Về Trang chủ",
  },
} as const;

export const HERO_COPY = {
  badge: "v_0.0.1 • Cẩm nang Nhập môn & Thực hành IT Toàn diện",
  headline:
    "Hiểu đúng bản chất Công nghệ Thông tin trước khi viết dòng code đầu tiên",
  subtitle:
    "AllAboutIT đồng hành cùng người mới bắt đầu: nắm vững kiến thức nền tảng bằng ngôn ngữ đời thường, hiểu tư duy từng ngôn ngữ lập trình và chọn công nghệ vừa tầm cho dự án đầu tay.",
  primaryCta: "Chọn công nghệ cho dự án",
  secondaryCta: "Xem Lộ trình học",
} as const;

export const GOAL_NAVIGATOR_COPY = {
  heading: "Bạn đang ở giai đoạn nào?",
  subtitle:
    "Chọn mục tiêu gần nhất với bạn hiện tại để xem hướng học và cách chuẩn bị phù hợp, không cần ôm đồm kiến thức thừa.",
  selectorAriaLabel: "Chọn giai đoạn học tập hoặc làm dự án của bạn",
  audienceLabel: "Phù hợp với",
  guidanceLabel: "Hướng đi gợi ý",
  focusLabel: "Việc nên ưu tiên trước",
  goals: [
    {
      id: "zero",
      title: "Mới tìm hiểu từ con số 0",
      audience: "Dành cho người chưa biết bắt đầu học IT từ đâu",
      guidance:
        "Hãy bắt đầu bằng việc nắm các khái niệm nền tảng về cách website, ứng dụng và dữ liệu hoạt động trước khi vội chọn ngôn ngữ lập trình.",
      focusPoints: [
        "Hiểu một trang web hoặc ứng dụng hoạt động qua những phần nào từ màn hình đến nơi lưu dữ liệu.",
        "Làm quen tư duy giải quyết vấn đề và vai trò của từng nhóm ngôn ngữ lập trình.",
        "Học theo từng chủ đề nhỏ tại Lộ trình học và tự đánh dấu tiến độ theo nhịp độ riêng.",
      ],
      ctaLabel: "Bắt đầu tại Ngôn ngữ lập trình",
      ctaHref: "/programing_language",
    },
    {
      id: "course-project",
      title: "Làm Đồ án môn học",
      audience:
        "Dành cho sinh viên cần dựng sản phẩm chạy được rõ ràng, đúng trọng tâm",
      guidance:
        "Ưu tiên chọn bộ công nghệ gọn nhẹ, dễ cài đặt, dễ triển khai và tập trung giải quyết trọn vẹn luồng tính năng chính của đề bài.",
      focusPoints: [
        "Giữ cấu trúc dự án đơn giản để cả nhóm dễ đọc, dễ chạy thử và bảo vệ đồ án đúng hạn.",
        "Tránh chia nhỏ hệ thống quá mức khi lượng người dùng thực tế chỉ ở quy mô bài tập.",
        "Dùng công cụ Gợi ý công nghệ để kiểm tra sự tương thích và nhận bộ khung khởi tạo nhanh.",
      ],
      ctaLabel: "Chọn công nghệ cho Đồ án môn",
      ctaHref: "/calculator?scale=%C4%90AMH",
    },
    {
      id: "capstone",
      title: "Làm Đồ án tốt nghiệp",
      audience:
        "Dành cho dự án quy mô đầy đủ hơn, cần tổ chức bài bản và có chiều sâu",
      guidance:
        "Chú trọng cách phân tách phần giao diện người dùng, phần xử lý nghiệp vụ và nơi lưu trữ dữ liệu mạch lạc để dễ giải thích và mở rộng.",
      focusPoints: [
        "Thiết kế ranh giới rõ ràng giữa giao diện, xử lý logic và cơ sở dữ liệu ngay từ đầu.",
        "Chuẩn hóa biến môi trường, kiểm tra dữ liệu đầu vào và phân quyền người dùng an toàn.",
        "Ước lượng công nghệ phù hợp với bài toán của bạn tại trang Gợi ý công nghệ.",
      ],
      ctaLabel: "Ước lượng cho Đồ án tốt nghiệp",
      ctaHref: "/calculator?scale=%C4%90ATN",
    },
    {
      id: "mvp",
      title: "Xây sản phẩm khởi nghiệp (MVP)",
      audience:
        "Dành cho người muốn đưa ý tưởng ra thực tế nhanh, dễ mở rộng về sau",
      guidance:
        "Chọn công cụ vừa tầm để ra mắt sớm phiên bản đầu tiên, kiểm chứng với người dùng thật mà không tự làm phức tạp hệ thống quá sớm.",
      focusPoints: [
        "Tập trung vào tính năng cốt lõi mang lại giá trị cho người dùng thay vì tối ưu hạ tầng sớm.",
        "Chọn công nghệ phổ biến, dễ tuyển người đồng hành và có tài liệu rõ ràng.",
        "Thử mô phỏng cấu hình dự án và xuất bộ khung thư mục chuẩn chỉ trong vài bước.",
      ],
      ctaLabel: "Thiết kế cấu hình MVP",
      ctaHref: "/calculator?scale=Start%20Up",
    },
  ],
} as const;

export const LEARNING_JOURNEY_COPY = {
  heading: "Lộ trình 3 bước từ người mới đến tự dựng dự án",
  subtitle:
    "Đi từng bước chắc chắn để không bị ngợp giữa hàng trăm công cụ và khái niệm mới mỗi ngày.",
  steps: [
    {
      stepNumber: "Bước 01",
      title: "Nắm vững kiến thức nền tảng",
      description:
        "Hiểu cách internet, ứng dụng web, cơ sở dữ liệu và bảo mật vận hành bằng ngôn ngữ đời thường tại mục Ngôn ngữ lập trình.",
      ctaLabel: "Mở Ngôn ngữ lập trình",
      ctaHref: "/programing_language",
    },
    {
      stepNumber: "Bước 02",
      title: "Hiểu tư duy từng ngôn ngữ & Framework",
      description:
        "Biết mỗi ngôn ngữ và Framework sinh ra để giải quyết bài toán ở tầng nào thay vì học thuộc cú pháp rời rạc.",
      ctaLabel: "Khám phá Framework",
      ctaHref: "/framework",
    },
    {
      stepNumber: "Bước 03",
      title: "Chọn công nghệ vừa tầm & bắt tay làm",
      description:
        "Dùng công cụ Gợi ý công nghệ để chọn tổ hợp phù hợp với quy mô dự án của bạn và nhận cấu hình khởi tạo sẵn sàng.",
      ctaLabel: "Mở Gợi ý công nghệ",
      ctaHref: "/calculator",
    },
  ],
} as const;

export const VALUE_PILLARS_COPY = {
  heading: "3 Nguyên tắc thực hành cốt lõi",
  subtitle:
    "Những nguyên tắc giúp bạn học bền vững, làm việc hiệu quả cùng AI và không bị lạc lối khi dự án lớn dần.",
  pillars: [
    {
      id: "fundamentals-first",
      title: "Hiểu bản chất trước, dùng AI sau",
      description:
        "Vững tư duy gốc để tự tin kiểm soát, đọc hiểu và sửa được mã nguồn do AI hỗ trợ tạo ra.",
    },
    {
      id: "right-sized",
      title: "Vừa tầm quy mô, tránh rườm rà",
      description:
        "Mỗi bài toán có một mức độ phù hợp riêng — không ôm đồm công nghệ phức tạp khi chưa cần thiết.",
    },
    {
      id: "structured-practice",
      title: "Thực hành có cấu trúc ngay từ đầu",
      description:
        "Có sẵn bộ khung thư mục chuẩn, file cấu hình rõ ràng và lệnh khởi tạo nhanh khi bạn sẵn sàng bắt tay vào làm.",
    },
  ],
} as const;

export const CLI_QUICKSTART_COPY = {
  heading: "Khởi tạo nhanh dự án khi bạn đã sẵn sàng",
  subtitle:
    "Chạy trực tiếp trên terminal cá nhân để tạo sẵn bộ khung thư mục gọn gàng và kiểm tra môi trường làm việc trước khi code.",
  commands: [
    {
      id: "init",
      command: "npx allaboutit init",
      description:
        "Tạo nhanh bộ khung thư mục chuẩn, file cấu hình môi trường mẫu và hướng dẫn bắt đầu.",
    },
    {
      id: "doctor",
      command: "npx allaboutit doctor",
      description:
        "Kiểm tra tự động công cụ cần thiết và tính sẵn sàng của môi trường lập trình trên máy.",
    },
  ],
} as const;

export const SKILL_TREE_COPY = {
  badge: "Cẩm nang IT & Lập trình · Dữ liệu dùng chung",
  heading: "Cẩm nang Ngôn ngữ Lập trình & Kiến thức Nền tảng",
  subtitle:
    "Tra cứu lộ trình học chuẩn từ kiến thức nền tảng (Knowledge) đến từng ngôn ngữ lập trình (Programming Language) được đồng bộ trực tiếp từ hệ thống CMS.",
  loadingAriaLabel: "Đang tải cẩm nang ngôn ngữ lập trình",
  loadErrorTitle: "Không thể tải cây tri thức",
  loadErrorFallback: "Không thể tải dữ liệu cây tri thức từ Core API.",
  retryLabel: "Thử lại",
  emptyTitle: "Chưa có dữ liệu tri thức trong hệ thống",
  emptyDescriptionPrefix: "Quản trị viên cần chạy đồng bộ 1 chiều từ Google Drive CMS (",
  emptyDescriptionSuffix: ") tại trang quản trị để nạp danh mục bài học.",
  knowledgeEmptyTitle: "Chưa có tài liệu Knowledge nào được Admin đồng bộ",
  filteredEmptyTitle: "Không tìm thấy bài học hoặc chủ đề phù hợp với bộ lọc hiện tại",
  clearFiltersLabel: "Xóa bộ lọc",
  searchPlaceholder: "Tìm tên bài học, chủ đề, ngôn ngữ...",
  searchAriaLabel: "Tìm kiếm bài học và chủ đề",
  expandAllLabel: "Mở tất cả",
  collapseAllLabel: "Thu gọn",
  colorFilterLabel: "Nhãn màu:",
  clearColorLabel: "Xóa lọc màu",
  readLessonLabel: "Đọc bài",
  updatingBadgeLabel: "Đang cập nhật",
  hasSampleCodeBadge: "Có code mẫu",
  drawer: {
    closeAriaLabel: "Đóng chi tiết bài học",
    loadingAriaLabel: "Đang tải nội dung bài học",
    loadErrorFallback: "Không thể tải nội dung bài học từ server.",
    retryLabel: "Thử lại",
    goalHeading: "Mục tiêu bài học",
    practiceHeading: "Gợi ý thực hành",
    sourceHeading: "Mã nguồn tham khảo trên GitHub",
    openGithubLabel: "Mở mã nguồn trên GitHub",
    noSourceLabel: "Đang bổ sung mã nguồn tham khảo",
    relatedStacksTitle: "Công nghệ & Mẫu dự án liên quan",
    noRelatedStacks: "Chưa có công nghệ gợi ý khớp trực tiếp với bài học này.",
    openCalculatorLabel: "Mở Calculator",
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
  badge: "Cẩm nang Thực hành · Cấu hình Kiến trúc Cá nhân",
  title: "My Presets",
  description:
    "Lưu trữ, xem lại sơ đồ tầng, sao chép file .env chuẩn cổng và khởi tạo nhanh dự án từ các cấu hình bạn đã thiết kế trên Architecture Calculator.",
  ctaLabel: "Thiết kế cấu hình mới tại Calculator",
  searchPlaceholder: "Tìm theo tên Preset, lĩnh vực hoặc miền...",
  searchAriaLabel: "Tìm kiếm Preset",
  scaleFilterAriaLabel: "Lọc theo quy mô dự án",
  allScalesLabel: "Tất cả quy mô",
  loadingAriaLabel: "Đang tải danh sách Preset",
  loadErrorTitle: "Không thể tải danh sách Preset",
  loadErrorFallback: "Không thể kết nối máy chủ để tải Preset của bạn.",
  forbiddenError:
    "Bạn không có quyền truy cập hoặc chỉnh sửa Preset này (chỉ chủ sở hữu mới được phép).",
  validationErrorFallback:
    "Cấu hình hoặc biến môi trường (.env) chưa hợp lệ. Vui lòng kiểm tra lại.",
  retryLabel: "Thử lại",
  emptyTitle: "Bạn chưa lưu Preset kiến trúc nào",
  emptyDescription:
    "Hãy mở Architecture Calculator để chọn công nghệ cho từng tầng và lưu lại mẫu cấu hình đầu tiên của bạn.",
  filteredEmptyTitle: "Không tìm thấy Preset nào khớp bộ lọc hiện tại",
  clearFiltersLabel: "Xóa bộ lọc",
  viewDetailsLabel: "Xem chi tiết & .env",
  editLabel: "Sửa",
  deleteLabel: "Xóa",
  copyEnvLabel: "Copy .env",
  copyCliLabel: "Copy CLI",
  copiedLabel: "Đã chép!",
  cliPrefix: "npx allaboutit init --preset",
  updatedAtLabel: "Cập nhật",
  layersCountLabel: "tầng đã chọn",
  detailDrawer: {
    title: "Chi tiết Cấu hình Preset",
    closeAriaLabel: "Đóng chi tiết Preset",
    layersHeading: "Các tầng công nghệ đã chọn",
    cliHeading: "Lệnh khởi tạo nhanh với CLI",
    envHeading: "Nội dung .env đã sinh (Locked Ports)",
    noEnvFallback: "# Chưa có nội dung .env cho cấu hình này.",
    exportHeading: "Xuất cấu hình nhanh (1-Click Export)",
    exportDescription:
      "Đẩy cấu hình Preset lên kho lưu trữ cá nhân hoặc tải trực tiếp tệp .env để khởi tạo dự án.",
    exportGithubLabel: "Xuất sang GitHub",
    exportDriveLabel: "Xuất sang Google Drive",
    downloadEnvLabel: "Tải tệp .env",
    exportingLabel: "Đang xuất...",
    exportSuccessPrefix: "Đã xuất thành công:",
    exportErrorFallback:
      "Không thể xuất cấu hình. Vui lòng kiểm tra quyền kết nối OAuth hoặc thử lại sau.",
    githubRepoLabel: "Tên Repository GitHub",
    githubRepoPlaceholder: "vd: my-allaboutit-stack",
    githubRepoInvalidError:
      "Tên repository chỉ gồm chữ cái, số, '.', '_' hoặc '-' (1–100 ký tự).",
    githubPrivateLabel: "Tạo kho lưu trữ riêng tư (Private)",
    githubNotLinkedError:
      "Tài khoản chưa liên kết GitHub OAuth. Vui lòng đăng nhập lại bằng GitHub để cấp quyền tạo repository.",
    githubRepoExistsError:
      "Tên repository này đã tồn tại trên GitHub của bạn. Hãy chọn tên khác.",
    driveAuthButtonLabel: "Cấp quyền Google Drive (drive.file)",
    driveTokenLabel: "Google Drive Token (chỉ phạm vi drive.file, không lưu localStorage)",
    driveTokenPlaceholder: "Dán token OAuth2 drive.file tại đây...",
    driveFolderLabel: "Tên thư mục Drive (tùy chọn)",
    driveAuthRequiredError:
      "Cần cấp quyền Google Drive phạm vi tối thiểu (drive.file) trước khi xuất.",
    driveOpenAuthLinkLabel: "Mở trang cấp quyền Google Drive",
    openExportedLinkLabel: "Mở kết quả",
  },
  editModal: {
    title: "Chỉnh sửa Preset",
    closeAriaLabel: "Đóng hộp thoại chỉnh sửa Preset",
    titleLabel: "Tên Preset (2 – 120 ký tự)",
    titlePlaceholder: "VD: SaaS E-Commerce Modular Stack",
    scaleLabel: "Quy mô dự án (Scale)",
    fieldLabel: "Lĩnh vực (Field)",
    fieldPlaceholder: "VD: Full-Stack Web, AI...",
    domainLabel: "Miền nghiệp vụ (Domain)",
    domainPlaceholder: "VD: EdTech, FinTech...",
    envLabel: "Nội dung .env (tùy chọn)",
    titleLengthError: "Tên Preset phải từ 2 đến 120 ký tự.",
    cancelLabel: "Hủy",
    submitLabel: "Lưu thay đổi",
    submittingLabel: "Đang lưu...",
  },
  deleteModal: {
    title: "Xác nhận xóa Preset",
    closeAriaLabel: "Đóng hộp thoại xác nhận xóa",
    descriptionPrefix: "Bạn có chắc chắn muốn xóa Preset",
    descriptionSuffix: "? Thao tác này sẽ xóa vĩnh viễn cấu hình khỏi tài khoản của bạn.",
    cancelLabel: "Giữ lại",
    confirmLabel: "Xóa Preset",
    deletingLabel: "Đang xóa...",
  },
} as const;

export const ADMIN_COPY = {
  common: {
    retryLabel: "Thử lại",
    refreshLabel: "Làm mới",
    prevPage: "Trang trước",
    nextPage: "Trang sau",
    pagePrefix: "Trang",
    emptyValue: "—",
    cancelLabel: "Hủy",
    closeLabel: "Đóng",
  },
  dashboard: {
    badge: "Trung tâm Quản trị & Đồng bộ CMS",
    title: "Tổng quan Hệ thống & Đồng bộ 1 Chiều CMS",
    subtitle:
      "Theo dõi quy mô dữ liệu hiện hành và kích hoạt luồng đồng bộ chỉ đọc 1 chiều từ Google Sheets (Framework) và Google Drive (Knowledge / Programming_Language).",
    loadingAriaLabel: "Đang tải thống kê quản trị",
    loadErrorTitle: "Không thể tải thống kê hệ thống",
    loadErrorFallback: "Không thể kết nối Core API để lấy số liệu quản trị.",
    stats: {
      users: "Người dùng",
      presets: "Presets đã lưu",
      stacks: "TechStacks hoạt động",
      chunks: "Knowledge Chunks (RAG)",
      skillNodes: "Bài học Skill Tree",
      registryHash: "Registry Hash hiện hành",
      lastSync: "Lần đồng bộ gần nhất",
      neverSynced: "Chưa có lịch sử đồng bộ",
    },
    sync: {
      heading: "Điều khiển Đồng bộ 1 Chiều CMS (Readonly)",
      readonlyNotice:
        "Nguyên tắc an toàn: Hệ thống chỉ đọc 1 chiều từ Google Sheets Framework & Google Drive (Knowledge / Programming_Language) vào PostgreSQL + Redis, tuyệt đối không ghi ngược lên CMS.",
      sourceLabel: "Phạm vi đồng bộ hiện tại",
      defaultScopeSummary: "Toàn bộ nguồn CMS (Google Sheets Framework + Google Drive)",
      configureScopeButton: "Chọn File & Sheets đồng bộ",
      scopeSelectedTabsLabel: "Sheet tabs",
      scopeSelectedFoldersLabel: "Thư mục Drive",
      scopeSelectedFilesLabel: "File Drive lẻ",
      sourceOptions: {
        all: "Tất cả (Sheets + Drive)",
        sheets: "Chỉ Google Sheets (Framework)",
        drive: "Chỉ Google Drive (Knowledge & Ngôn ngữ)",
      },
      dryRunButton: "Dry Run (Kiểm tra thử)",
      dryRunRunning: "Đang kiểm tra thử...",
      syncNowButton: "Sync Now (Đồng bộ chính thức)",
      syncNowRunning: "Đang đồng bộ...",
      successTitle: "Đồng bộ hoàn tất thành công",
      dryRunSuccessTitle: "Kiểm tra thử (Dry Run) hợp lệ",
      recordsLabel: "Bản ghi xử lý",
      durationLabel: "Thời gian",
      hashLabel: "Version Hash",
      error422Title:
        "Phát hiện lỗi dữ liệu nguồn CMS (422 Unprocessable Entity) — Đã giữ nguyên snapshot hiện tại",
      error422Subtitle:
        "Vui lòng sửa các dòng bên dưới trực tiếp trên Google Sheets / Drive rồi chạy lại Dry Run hoặc Sync Now.",
      errorFallback: "Không thể thực hiện đồng bộ CMS.",
      tableHeaders: {
        sheetTab: "Sheet Tab / Nguồn",
        rowNumber: "Dòng (Row)",
        field: "Trường (Field)",
        message: "Chi tiết lỗi",
      },
      diffModal: {
        title: "Xem trước Thay đổi Đồng bộ CMS (Diff Preview)",
        subtitle:
          "Kiểm tra danh sách bản ghi sẽ được thêm mới, cập nhật hoặc ngừng kích hoạt trước khi ghi chính thức vào PostgreSQL & Redis.",
        errorTitle: "Không thể đồng bộ do phát hiện lỗi dữ liệu nguồn (422)",
        addedLabel: "Adding (Thêm mới)",
        changedLabel: "Changing (Cập nhật)",
        removedLabel: "Removing (Ngừng kích hoạt)",
        unchangedLabel: "Không đổi",
        emptyAdded: "Không có bản ghi thêm mới.",
        emptyChanged: "Không có bản ghi cập nhật.",
        emptyRemoved: "Không có bản ghi bị ngừng kích hoạt.",
        confirmButton: "Xác nhận Đồng bộ (Confirm Sync)",
        confirmingButton: "Đang ghi dữ liệu...",
        cancelButton: "Hủy bỏ",
        closeAriaLabel: "Đóng hộp thoại xem trước đồng bộ",
        scopeHeading: "Chọn phạm vi đồng bộ (Google Sheets & Google Drive)",
        scopeFilterPlaceholder: "Lọc nhanh tab hoặc tên file...",
        selectAllButton: "Chọn tất cả",
        clearAllButton: "Bỏ chọn",
        previewDiffButton: "Kiểm tra thay đổi (Preview Diff)",
        previewingDiffButton: "Đang kiểm tra thay đổi...",
        sheetsGroupTitle: "Google Sheets (Framework)",
        driveGroupTitle: "Google Drive (Knowledge & Programming_Language)",
        loadingSourcesLabel: "Đang tải danh sách Sheet tabs & Drive files...",
        sourcesFallbackNotice:
          "Đang dùng danh sách Sheet chuẩn (chưa tải được danh sách file Drive từ máy chủ).",
        emptySelectionWarning:
          "Vui lòng chọn ít nhất 1 Sheet tab hoặc 1 file/thư mục Google Drive để kiểm tra và đồng bộ.",
        expandFolderLabel: "Mở rộng file",
        collapseFolderLabel: "Thu gọn file",
        fullFolderBadge: "Toàn bộ thư mục",
        emptyDriveFilesLabel: "Không có file phù hợp trong thư mục này.",
      },
    },
    telemetry: {
      heading: "Đồng bộ GitHub Telemetry",
      description:
        "Cập nhật số sao (stars) và thời điểm commit gần nhất của các TechStack từ GitHub API.",
      triggerButton: "Đồng bộ GitHub Telemetry",
      runningButton: "Đang cập nhật Telemetry...",
      successTitle: "Đã cập nhật GitHub Telemetry thành công",
      errorFallback: "Không thể đồng bộ GitHub Telemetry.",
    },
  },
  stacks: {
    badge: "SCR-08 · Quản trị TechStacks & Templates",
    title: "Quản trị Danh mục TechStack",
    subtitle:
      "Kiểm duyệt, tạo mới, cập nhật hoặc lưu trữ các công nghệ theo từng tầng kiến trúc (Client, Server, AI, Mobile...).",
    createButton: "Thêm TechStack mới",
    searchPlaceholder: "Tìm theo tên, slug hoặc ngôn ngữ...",
    searchAriaLabel: "Tìm kiếm TechStack",
    layerAllLabel: "Tất cả tầng",
    statusAllLabel: "Trạng thái mặc định (APPROVED)",
    loadingAriaLabel: "Đang tải danh sách TechStack",
    loadErrorTitle: "Không thể tải danh sách TechStack",
    loadErrorFallback: "Không thể tải danh mục TechStack từ Core API.",
    emptyTitle: "Chưa có TechStack nào khớp bộ lọc",
    emptyDescription:
      "Thử thay đổi bộ lọc tầng/trạng thái hoặc đồng bộ dữ liệu từ Google Sheets Framework.",
    tableHeaders: {
      name: "Tên & Slug",
      layer: "Tầng",
      language: "Ngôn ngữ",
      port: "Port",
      status: "Trạng thái",
      actions: "Thao tác",
    },
    editLabel: "Sửa",
    archiveLabel: "Lưu trữ",
    archivingLabel: "Đang lưu trữ...",
    modal: {
      createTitle: "Thêm TechStack mới",
      editTitle: "Cập nhật TechStack",
      closeAriaLabel: "Đóng hộp thoại TechStack",
      nameLabel: "Tên hiển thị *",
      namePlaceholder: "VD: NestJS",
      slugLabel: "Slug (tự tạo nếu để trống)",
      slugPlaceholder: "VD: server-nestjs",
      layerLabel: "Tầng kiến trúc *",
      languageLabel: "Ngôn ngữ lập trình",
      languagePlaceholder: "VD: TypeScript",
      portLabel: "Port mặc định (không dùng 5432, 6379)",
      portPlaceholder: "VD: 3000",
      repoUrlLabel: "GitHub Repository URL",
      repoUrlPlaceholder: "https://github.com/owner/repo",
      statusLabel: "Trạng thái kiểm duyệt",
      submitCreate: "Tạo TechStack",
      submitEdit: "Lưu cập nhật",
      submitting: "Đang lưu...",
      forbiddenPortError:
        "Không được sử dụng cổng nội bộ PostgreSQL (5432) hoặc Redis (6379).",
      layerPortMismatchError:
        "Cổng mặc định không khớp với cổng khóa cứng của tầng này",
      saveErrorFallback: "Không thể lưu TechStack. Kiểm tra lại dữ liệu nhập.",
    },
  },
  syncLogs: {
    badge: "SCR-09 · Nhật ký Đồng bộ & Kiểm tra Rollback",
    title: "Lịch sử Đồng bộ CMS & Lỗi 422",
    subtitle:
      "Theo dõi toàn bộ các phiên đồng bộ tự động/thủ công, kiểm tra trạng thái SUCCESS / FAILED / ROLLED_BACK và chi tiết lỗi theo từng dòng.",
    sourceAllLabel: "Tất cả nguồn",
    statusAllLabel: "Tất cả trạng thái",
    loadingAriaLabel: "Đang tải lịch sử đồng bộ",
    loadErrorTitle: "Không thể tải lịch sử đồng bộ",
    loadErrorFallback: "Không thể kết nối API lịch sử đồng bộ.",
    emptyTitle: "Chưa có nhật ký đồng bộ nào",
    emptyDescription:
      "Chạy Dry Run hoặc Sync Now tại trang Tổng quan Quản trị để ghi nhận nhật ký đầu tiên.",
    tableHeaders: {
      time: "Thời gian",
      source: "Nguồn",
      status: "Trạng thái",
      records: "Số bản ghi",
      duration: "Thời lượng",
      triggeredBy: "Người thực hiện",
      actions: "Chi tiết",
    },
    inspectButton: "Xem log",
    drawer: {
      title: "Chi tiết Phiên Đồng bộ",
      closeAriaLabel: "Đóng chi tiết log đồng bộ",
      loadingAriaLabel: "Đang tải chi tiết log",
      loadErrorFallback: "Không thể tải chi tiết log đồng bộ.",
      snapshotLabel: "Snapshot Hash",
      errorMessageLabel: "Thông báo lỗi",
      errorDetailsHeading: "Danh sách lỗi chi tiết (422 Rollback Inspector)",
      noErrorsText: "Phiên đồng bộ này không ghi nhận lỗi chi tiết.",
    },
  },
  users: {
    badge: "SCR-10 · Quản trị Người dùng & Phân quyền RBAC",
    title: "Danh bạ Người dùng & Phân quyền",
    subtitle:
      "Quản lý vai trò 4 cấp (GUEST, MEMBER, CONTRIBUTOR, ADMIN). Hệ thống tự động chặn thao tác tự hạ quyền hoặc hạ quyền Admin cuối cùng.",
    searchPlaceholder: "Tìm theo username, email hoặc GitHub ID...",
    searchAriaLabel: "Tìm kiếm người dùng",
    roleAllLabel: "Tất cả vai trò",
    loadingAriaLabel: "Đang tải danh sách người dùng",
    loadErrorTitle: "Không thể tải danh sách người dùng",
    loadErrorFallback: "Không thể kết nối API quản trị người dùng.",
    emptyTitle: "Không tìm thấy người dùng nào",
    emptyDescription: "Thử thay đổi từ khóa tìm kiếm hoặc bộ lọc vai trò.",
    tableHeaders: {
      user: "Người dùng",
      email: "Email",
      role: "Vai trò hiện tại",
      activity: "Hoạt động",
      createdAt: "Ngày tham gia",
      updateRole: "Cập nhật vai trò",
    },
    presetsUnit: "presets",
    updatingLabel: "Đang cập nhật...",
    roleUpdateSuccess: "Đã cập nhật vai trò thành công.",
    roleUpdateErrorFallback: "Không thể cập nhật vai trò người dùng.",
    confirmModal: {
      title: "Xác nhận thay đổi vai trò",
      closeAriaLabel: "Đóng hộp thoại xác nhận đổi vai trò",
      descriptionPrefix: "Bạn có chắc chắn muốn đổi vai trò của tài khoản",
      descriptionMid: "từ",
      descriptionSuffix: "sang",
      cancelLabel: "Hủy",
      confirmLabel: "Xác nhận đổi vai trò",
      submittingLabel: "Đang cập nhật...",
    },
  },
} as const;

export const AUTH_MODAL_COPY = {
  eyebrow: "Xác thực tài khoản",
  title: "Đăng nhập tài khoản",
  subtitle:
    "Lưu tiến độ học tập trên Lộ trình học, quản lý cấu hình dự án cá nhân và đồng bộ nhanh.",
  closeAriaLabel: "Đóng hộp thoại đăng nhập",
  githubButton: "Tiếp tục với GitHub",
  googleButton: "Tiếp tục với Google",
  emailDivider: "Hoặc đăng nhập qua Email",
  emailLabel: "Địa chỉ Email",
  emailPlaceholder: "ban@example.com",
  invalidEmailError: "Vui lòng nhập địa chỉ email hợp lệ",
  sendOtpError: "Không thể gửi mã xác nhận. Vui lòng thử lại",
  sendOtpButton: "Gửi mã xác thực 6 ký tự",
  otpSentPrefix: "Mã đã gửi tới",
  changeEmailButton: "Đổi email",
  otpLabel: "Mã xác thực 6 ký tự",
  otpIncompleteError: "Vui lòng nhập đủ 6 ký tự xác thực",
  otpInvalidError: "Mã xác thực không hợp lệ hoặc đã hết hạn",
  verifyOtpButton: "Xác nhận đăng nhập",
  otpValidity: "Hiệu lực 5 phút",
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
    workspaceLabel: "Không gian của tôi",
    skillTreeLabel: "Mở Ngôn ngữ lập trình",
  },
  e404: {
    statusCode: "404",
    title: "Không tìm thấy trang",
    description:
      "Trang bạn đang tìm kiếm không tồn tại, đã được di chuyển hoặc đường dẫn chưa chính xác.",
    backHomeLabel: "Trang chủ",
    skillTreeLabel: "Ngôn ngữ lập trình",
    frameworkLabel: "Framework",
    calculatorLabel: "Gợi ý công nghệ",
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

export const PORTAL_STATUS_COPY = {
  readyLabel: "Hệ thống sẵn sàng",
  degradedLabel: "Đang bảo trì một phần",
  checkingLabel: "Đang kiểm tra trạng thái...",
  combinationsUnit: "tổ hợp mẫu",
  termsUnit: "thuật ngữ nền tảng",
  tutorialUnit: "hướng dẫn nhập môn",
} as const;

export const FRAMEWORK_COPY = {
  badge: "Cẩm nang Thực hành · Danh mục Framework theo Tầng",
  heading: "Thư viện Framework & Công nghệ theo Tầng",
  subtitle:
    "Tra cứu vai trò, ngôn ngữ chính, quy mô dự án phù hợp và lệnh khởi tạo nhanh của từng công nghệ trước khi đưa vào bản thiết kế hệ thống.",
  searchPlaceholder: "Tìm theo tên framework, ngôn ngữ hoặc từ khóa...",
  searchAriaLabel: "Tìm kiếm Framework",
  languageAllLabel: "Mọi ngôn ngữ",
  scaleAllLabel: "Mọi quy mô",
  loadingAriaLabel: "Đang tải danh sách Framework",
  loadErrorTitle: "Không thể tải danh mục Framework",
  loadErrorFallback: "Không thể kết nối máy chủ để tải danh mục Framework.",
  retryLabel: "Thử lại",
  emptyTitle: "Chưa có dữ liệu Framework trong hệ thống",
  emptyDescriptionPrefix:
    "Quản trị viên cần chạy đồng bộ 1 chiều từ Google Sheets CMS (",
  emptyDescriptionSuffix: ") để nạp danh mục công nghệ.",
  filteredEmptyTitle: "Không tìm thấy Framework khớp với bộ lọc hiện tại",
  clearFiltersLabel: "Xóa bộ lọc",
  starsLabel: "GitHub Stars",
  portLabel: "Cổng chuẩn",
  templateLabel: "Kiến trúc mẫu",
  layers: {
    all: "Tất cả",
    client: "Client (Web Frontend)",
    server: "Server (Backend API)",
    ai: "AI & Machine Learning",
    mobile: "Mobile App",
    desktop: "Desktop App",
    blockchain: "Blockchain & Web3",
    cli: "CLI & Terminal",
    extension: "Extension (Browser / IDE)",
    game: "Game Development",
    iot: "IoT & Embedded",
    devops: "DevOps & Hạ tầng",
  },
  drawer: {
    closeAriaLabel: "Đóng chi tiết Framework",
    overviewHeading: "Tổng quan & Vai trò kiến trúc",
    whenToUseHeading: "Khi nào nên dùng",
    whenNotToUseHeading: "Khi nào nên tránh",
    cliHeading: "Lệnh khởi tạo nhanh",
    copyCliLabel: "Sao chép",
    copiedLabel: "Đã sao chép",
    openCalculatorCta: "Phối hợp trong Calculator",
    viewRepoLabel: "Xem mã nguồn GitHub",
  },
} as const;

export const USER_WORKSPACE_COPY = {
  nav: {
    overview: "Tổng quan",
    presets: "Dự án của tôi",
    settings: "Cài đặt",
    aiCopilot: "Trợ lý AI",
    contribute: "Đóng góp",
    comingSoonBadge: "v_0.0.2",
  },
  overview: {
    badge: "Không gian cá nhân · Workspace",
    heading: "Không gian làm việc của bạn",
    subtitle:
      "Theo dõi các cấu hình dự án đã lưu, tiến độ tự học trên cây tri thức và truy cập nhanh các công cụ thực hành.",
    settingsCta: "Cài đặt tài khoản",
    kpis: {
      presetsTitle: "Preset đã lưu",
      presetsSubtitle: "Cấu hình kiến trúc cá nhân",
      skillsTitle: "Chủ đề đã hoàn thành",
      skillsSubtitle: "Tiến độ tự học cá nhân",
      accountTitle: "Trạng thái tài khoản",
      accountVerified: "Đã xác thực phiên",
    },
    recentPresetsHeading: "Preset gần đây",
    viewAllPresetsLabel: "Xem tất cả",
    emptyPresetsTitle: "Bạn chưa có Preset nào",
    emptyPresetsDescription:
      "Mở công cụ Gợi ý công nghệ để thiết kế và lưu cấu hình đầu tiên của bạn.",
    openCalculatorLabel: "Mở Gợi ý công nghệ",
    recentProgressHeading: "Tiến độ học tập gần đây",
    openSkillTreeLabel: "Tiếp tục học",
    quickActionsHeading: "Lối tắt nhanh",
    loadErrorTitle: "Không thể tải dữ liệu không gian cá nhân",
    retryLabel: "Thử lại",
  },
} as const;

export const USER_SETTINGS_COPY = {
  badge: "Không gian cá nhân · Cài đặt",
  heading: "Cài đặt Tài khoản & Tùy chọn",
  subtitle:
    "Quản lý thông tin hiển thị, trạng thái liên kết tài khoản OAuth, tùy chọn giao diện và phiên đăng nhập hiện tại.",
  profile: {
    heading: "Thông tin hồ sơ",
    usernameLabel: "Tên hiển thị (Username)",
    emailLabel: "Địa chỉ Email",
    noEmail: "Chưa liên kết email",
    saveButton: "Lưu thay đổi",
    savingButton: "Đang lưu...",
    saveSuccess: "Đã cập nhật tên hiển thị thành công.",
    saveFallbackNotice:
      "Máy chủ hiện chưa hỗ trợ cập nhật trực tiếp tên hiển thị. Dữ liệu phiên giữ nguyên.",
    usernameLengthError: "Tên hiển thị phải từ 2 đến 50 ký tự.",
  },
  connections: {
    heading: "Tài khoản liên kết (OAuth & Email)",
    subtitle:
      "Các phương thức xác thực dùng để đăng nhập và xuất cấu hình dự án 1-Click.",
    githubLabel: "GitHub OAuth (1-Click Repo Export)",
    googleLabel: "Google OAuth (Google Drive Export)",
    emailOtpLabel: "Email OTP (Đăng nhập không mật khẩu)",
    connectedBadge: "Đã liên kết",
    notConnectedBadge: "Chưa liên kết",
    connectButton: "Liên kết ngay",
  },
  preferences: {
    heading: "Tùy chọn không gian làm việc",
    themeLabel: "Giao diện hiển thị",
    themeOptions: {
      light: "Sáng (Light)",
      dark: "Tối (Dark)",
      system: "Theo hệ thống",
    },
    defaultScaleLabel: "Quy mô dự án mặc định khi mở Calculator",
    savedToast: "Đã lưu tùy chọn không gian làm việc.",
  },
  session: {
    heading: "Phiên đăng nhập & Bảo mật",
    roleLabel: "Vai trò hiện tại",
    statusLabel: "Trạng thái phiên",
    activeStatus: "Đang hoạt động",
    logoutButton: "Đăng xuất khỏi phiên hiện tại",
    loggingOutButton: "Đang đăng xuất...",
  },
} as const;
