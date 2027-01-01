import { isIconPackId, type IconPackId } from "./iconPackTypes";

export type NoteTemplateType =
  | "blank"
  | "canvas-mindmap"
  | "canvas-kanban"
  | "canvas-flowchart"
  | "canvas-study"
  | "canvas-decision-tree"
  | "canvas-system-arch"
  | "canvas-user-flow"
  | "canvas-swot"
  | "canvas-retro"
  | "canvas-roadmap"
  | "canvas-er-diagram"
  | "canvas-weekly-planner"
  | "meeting"
  | "daily"
  | "project"
  | "todo"
  | "study"
  | "bug"
  | "weekly-review"
  | "book-notes"
  | "cornell-notes"
  | "content-planner"
  | "api-doc"
  | "habit-tracker"
  | "monthly-budget"
  | "travel-itinerary"
  | "basic-website"
  | "landing-page"
  | "portfolio"
  | "blog"
  | "dashboard"
  | "documentation"
  | "link-tree"
  | "invoice"
  | "pricing-table"
  | "event-invite"
  | "restaurant-menu"
  | "faq-page"
  | "notes"
  | "journal"
  | "readme"
  | "changelog"
  | "work-log"
  | "lecture-notes"
  | "server-config"
  | "incident-report"
  | "shopping-list"
  | "recipe-txt";

export interface TemplateMetadata {
  type: NoteTemplateType;
  titleKey: string;
  defaultTitleEn: string;
  defaultTitleTh: string;
  filePrefix: string;
  icon?: string;
  iconColor?: string;
  tags?: string[];
  icons?: Record<IconPackId, string>;
}

export const NOTE_TEMPLATE_METADATA: Record<NoteTemplateType, TemplateMetadata> = {
  daily: {
    type: "daily",
    titleKey: "templates.dailyTitle",
    defaultTitleEn: "Daily Note",
    defaultTitleTh: "บันทึกประจำวัน",
    filePrefix: "Daily",
    icon: "lucide:Calendar",
    iconColor: "#10b981",
    tags: ["daily", "journal"],
    icons: {
      lucide: "lucide:Calendar",
      tabler: "tabler:IconCalendar",
      phosphor: "phosphor:Calendar",
      "phosphor-duotone": "phosphor-duotone:Calendar",
      remix: "remix:RiCalendarLine",
      iconoir: "iconoir:Calendar",
    },
  },
  todo: {
    type: "todo",
    titleKey: "templates.todoTitle",
    defaultTitleEn: "To-Do List",
    defaultTitleTh: "รายการสิ่งที่ต้องทำ",
    filePrefix: "Todo",
    icon: "lucide:CheckSquare",
    iconColor: "#3b82f6",
    tags: ["todo", "tasks"],
    icons: {
      lucide: "lucide:CheckSquare",
      tabler: "tabler:IconSquareCheck",
      phosphor: "phosphor:CheckSquare",
      "phosphor-duotone": "phosphor-duotone:CheckSquare",
      remix: "remix:RiCheckboxLine",
      iconoir: "iconoir:CheckSquare",
    },
  },
  meeting: {
    type: "meeting",
    titleKey: "templates.meetingTitle",
    defaultTitleEn: "Meeting Notes",
    defaultTitleTh: "บันทึกการประชุม",
    filePrefix: "Meeting",
    icon: "lucide:Users",
    iconColor: "#8b5cf6",
    tags: ["meeting", "work"],
    icons: {
      lucide: "lucide:Users",
      tabler: "tabler:IconUsers",
      phosphor: "phosphor:Users",
      "phosphor-duotone": "phosphor-duotone:Users",
      remix: "remix:RiGroupLine",
      iconoir: "iconoir:Group",
    },
  },
  project: {
    type: "project",
    titleKey: "templates.projectTitle",
    defaultTitleEn: "Project Plan",
    defaultTitleTh: "แผนงานโครงการ",
    filePrefix: "Project",
    icon: "lucide:Briefcase",
    iconColor: "#f59e0b",
    tags: ["project", "planning"],
    icons: {
      lucide: "lucide:Briefcase",
      tabler: "tabler:IconBriefcase",
      phosphor: "phosphor:Briefcase",
      "phosphor-duotone": "phosphor-duotone:Briefcase",
      remix: "remix:RiBriefcaseLine",
      iconoir: "iconoir:Suitcase",
    },
  },
  study: {
    type: "study",
    titleKey: "templates.studyTitle",
    defaultTitleEn: "Idea Brainstorm",
    defaultTitleTh: "ระดมความคิด",
    filePrefix: "Brainstorm",
    icon: "lucide:Lightbulb",
    iconColor: "#f43f5e",
    tags: ["study", "research"],
    icons: {
      lucide: "lucide:Lightbulb",
      tabler: "tabler:IconBulb",
      phosphor: "phosphor:Lightbulb",
      "phosphor-duotone": "phosphor-duotone:Lightbulb",
      remix: "remix:RiLightbulbLine",
      iconoir: "iconoir:LightBulb",
    },
  },
  bug: {
    type: "bug",
    titleKey: "templates.bugTitle",
    defaultTitleEn: "Bug Report",
    defaultTitleTh: "รายงานปัญหา",
    filePrefix: "Bug",
    icon: "lucide:Bug",
    iconColor: "#ef4444",
    tags: ["bug", "issue"],
    icons: {
      lucide: "lucide:Bug",
      tabler: "tabler:IconBug",
      phosphor: "phosphor:Bug",
      "phosphor-duotone": "phosphor-duotone:Bug",
      remix: "remix:RiBugLine",
      iconoir: "iconoir:Bug",
    },
  },
  "weekly-review": {
    type: "weekly-review",
    titleKey: "settings.optWeeklyReview",
    defaultTitleEn: "Weekly Review",
    defaultTitleTh: "สรุปประจำสัปดาห์",
    filePrefix: "Weekly",
    icon: "lucide:CalendarCheck",
    iconColor: "#0ea5e9",
    tags: ["review"],
    icons: {
      lucide: "lucide:CalendarCheck",
      tabler: "tabler:IconCalendarStats",
      phosphor: "phosphor:CalendarCheck",
      "phosphor-duotone": "phosphor-duotone:CalendarCheck",
      remix: "remix:RiCalendarCheckLine",
      iconoir: "iconoir:CalendarCheck",
    },
  },
  "book-notes": {
    type: "book-notes",
    titleKey: "settings.optBookNotes",
    defaultTitleEn: "Book Notes",
    defaultTitleTh: "สรุปหนังสือ",
    filePrefix: "Book",
    icon: "lucide:Bookmark",
    iconColor: "#a855f7",
    tags: ["reading", "books"],
    icons: {
      lucide: "lucide:Bookmark",
      tabler: "tabler:IconBookmark",
      phosphor: "phosphor:BookmarkSimple",
      "phosphor-duotone": "phosphor-duotone:BookmarkSimple",
      remix: "remix:RiBookmarkLine",
      iconoir: "iconoir:Bookmark",
    },
  },
  "basic-website": {
    type: "basic-website",
    titleKey: "settings.optHtmlBasic",
    defaultTitleEn: "Basic Website",
    defaultTitleTh: "Basic Website",
    filePrefix: "Website",
    icon: "lucide:Globe",
    iconColor: "#3b82f6",
    icons: {
      lucide: "lucide:Globe",
      tabler: "tabler:IconWorld",
      phosphor: "phosphor:Globe",
      "phosphor-duotone": "phosphor-duotone:Globe",
      remix: "remix:RiGlobalLine",
      iconoir: "iconoir:Globe",
    },
  },
  "landing-page": {
    type: "landing-page",
    titleKey: "settings.optHtmlLanding",
    defaultTitleEn: "Landing Page",
    defaultTitleTh: "Landing Page",
    filePrefix: "Landing",
    icon: "lucide:Rocket",
    iconColor: "#f43f5e",
    icons: {
      lucide: "lucide:Rocket",
      tabler: "tabler:IconRocket",
      phosphor: "phosphor:Rocket",
      "phosphor-duotone": "phosphor-duotone:Rocket",
      remix: "remix:RiRocketLine",
      iconoir: "iconoir:Rocket",
    },
  },
  portfolio: {
    type: "portfolio",
    titleKey: "settings.optHtmlPortfolio",
    defaultTitleEn: "Portfolio",
    defaultTitleTh: "Portfolio",
    filePrefix: "Portfolio",
    icon: "lucide:User",
    iconColor: "#10b981",
    icons: {
      lucide: "lucide:User",
      tabler: "tabler:IconUser",
      phosphor: "phosphor:User",
      "phosphor-duotone": "phosphor-duotone:User",
      remix: "remix:RiUserLine",
      iconoir: "iconoir:User",
    },
  },
  blog: {
    type: "blog",
    titleKey: "settings.optHtmlBlog",
    defaultTitleEn: "Blog",
    defaultTitleTh: "Blog",
    filePrefix: "Blog",
    icon: "lucide:BookOpen",
    iconColor: "#8b5cf6",
    icons: {
      lucide: "lucide:BookOpen",
      tabler: "tabler:IconBook",
      phosphor: "phosphor:BookOpen",
      "phosphor-duotone": "phosphor-duotone:BookOpen",
      remix: "remix:RiBookOpenLine",
      iconoir: "iconoir:OpenBook",
    },
  },
  dashboard: {
    type: "dashboard",
    titleKey: "settings.optHtmlDashboard",
    defaultTitleEn: "Dashboard",
    defaultTitleTh: "Dashboard",
    filePrefix: "Dashboard",
    icon: "lucide:LayoutDashboard",
    iconColor: "#06b6d4",
    icons: {
      lucide: "lucide:LayoutDashboard",
      tabler: "tabler:IconDashboard",
      phosphor: "phosphor:SquaresFour",
      "phosphor-duotone": "phosphor-duotone:SquaresFour",
      remix: "remix:RiDashboardLine",
      iconoir: "iconoir:ViewGrid",
    },
  },
  documentation: {
    type: "documentation",
    titleKey: "settings.optHtmlDoc",
    defaultTitleEn: "Documentation",
    defaultTitleTh: "Documentation",
    filePrefix: "Docs",
    icon: "lucide:FileCode",
    iconColor: "#6366f1",
    icons: {
      lucide: "lucide:FileCode",
      tabler: "tabler:IconCode",
      phosphor: "phosphor:CodeBlock",
      "phosphor-duotone": "phosphor-duotone:CodeBlock",
      remix: "remix:RiFileCodeLine",
      iconoir: "iconoir:CodeBracketsSquare",
    },
  },
  "link-tree": {
    type: "link-tree",
    titleKey: "settings.optHtmlLinks",
    defaultTitleEn: "Link in Bio",
    defaultTitleTh: "Link in Bio",
    filePrefix: "Links",
    icon: "lucide:Share2",
    iconColor: "#ec4899",
    icons: {
      lucide: "lucide:Share2",
      tabler: "tabler:IconShare",
      phosphor: "phosphor:ShareNetwork",
      "phosphor-duotone": "phosphor-duotone:ShareNetwork",
      remix: "remix:RiShareLine",
      iconoir: "iconoir:ShareAndroid",
    },
  },
  notes: {
    type: "notes",
    titleKey: "settings.optTxtNotes",
    defaultTitleEn: "Notes",
    defaultTitleTh: "Notes",
    filePrefix: "Notes",
    icon: "lucide:FileText",
    iconColor: "#64748b",
    icons: {
      lucide: "lucide:FileText",
      tabler: "tabler:IconFileText",
      phosphor: "phosphor:FileText",
      "phosphor-duotone": "phosphor-duotone:FileText",
      remix: "remix:RiFileTextLine",
      iconoir: "iconoir:Page",
    },
  },
  journal: {
    type: "journal",
    titleKey: "settings.optTxtJournal",
    defaultTitleEn: "Journal",
    defaultTitleTh: "Journal",
    filePrefix: "Journal",
    icon: "lucide:Calendar",
    iconColor: "#10b981",
    icons: {
      lucide: "lucide:Calendar",
      tabler: "tabler:IconCalendar",
      phosphor: "phosphor:Calendar",
      "phosphor-duotone": "phosphor-duotone:Calendar",
      remix: "remix:RiCalendarLine",
      iconoir: "iconoir:JournalPage",
    },
  },
  readme: {
    type: "readme",
    titleKey: "settings.optTxtReadme",
    defaultTitleEn: "README",
    defaultTitleTh: "README",
    filePrefix: "README",
    icon: "lucide:BookOpen",
    iconColor: "#6366f1",
    icons: {
      lucide: "lucide:BookOpen",
      tabler: "tabler:IconBook",
      phosphor: "phosphor:BookOpen",
      "phosphor-duotone": "phosphor-duotone:BookOpen",
      remix: "remix:RiBookOpenLine",
      iconoir: "iconoir:OpenBook",
    },
  },
  changelog: {
    type: "changelog",
    titleKey: "settings.optTxtChangelog",
    defaultTitleEn: "CHANGELOG",
    defaultTitleTh: "CHANGELOG",
    filePrefix: "CHANGELOG",
    icon: "lucide:History",
    iconColor: "#f97316",
    icons: {
      lucide: "lucide:History",
      tabler: "tabler:IconHistory",
      phosphor: "phosphor:ClockCounterClockwise",
      "phosphor-duotone": "phosphor-duotone:ClockCounterClockwise",
      remix: "remix:RiHistoryLine",
      iconoir: "iconoir:ClockRotateRight",
    },
  },
  "work-log": {
    type: "work-log",
    titleKey: "settings.optTxtWorkLog",
    defaultTitleEn: "Work Log",
    defaultTitleTh: "Work Log",
    filePrefix: "WorkLog",
    icon: "lucide:Clock",
    iconColor: "#14b8a6",
    icons: {
      lucide: "lucide:Clock",
      tabler: "tabler:IconClock",
      phosphor: "phosphor:Clock",
      "phosphor-duotone": "phosphor-duotone:Clock",
      remix: "remix:RiTimeLine",
      iconoir: "iconoir:Clock",
    },
  },
  "cornell-notes": {
    type: "cornell-notes",
    titleKey: "settings.optCornellNotes",
    defaultTitleEn: "Cornell Notes",
    defaultTitleTh: "โน้ตแบบคอร์เนลล์",
    filePrefix: "Cornell",
    icon: "lucide:GraduationCap",
    iconColor: "#6366f1",
    tags: ["notes"],
    icons: {
      lucide: "lucide:GraduationCap",
      tabler: "tabler:IconSchool",
      phosphor: "phosphor:GraduationCap",
      "phosphor-duotone": "phosphor-duotone:GraduationCap",
      remix: "remix:RiGraduationCapLine",
      iconoir: "iconoir:GraduationCap",
    },
  },
  "content-planner": {
    type: "content-planner",
    titleKey: "settings.optContentPlanner",
    defaultTitleEn: "Content & Video Planner",
    defaultTitleTh: "วางแผนคอนเทนต์และสคริปต์",
    filePrefix: "ContentPlan",
    icon: "lucide:Video",
    iconColor: "#ef4444",
    tags: ["content", "planning"],
    icons: {
      lucide: "lucide:Video",
      tabler: "tabler:IconVideo",
      phosphor: "phosphor:VideoCamera",
      "phosphor-duotone": "phosphor-duotone:VideoCamera",
      remix: "remix:RiVideoLine",
      iconoir: "iconoir:VideoCamera",
    },
  },
  "api-doc": {
    type: "api-doc",
    titleKey: "settings.optApiDoc",
    defaultTitleEn: "API Specification",
    defaultTitleTh: "เอกสารสเปก API",
    filePrefix: "APISpec",
    icon: "lucide:Code2",
    iconColor: "#0ea5e9",
    tags: ["api", "docs"],
    icons: {
      lucide: "lucide:Code2",
      tabler: "tabler:IconCode",
      phosphor: "phosphor:Code",
      "phosphor-duotone": "phosphor-duotone:Code",
      remix: "remix:RiCodeSSlashLine",
      iconoir: "iconoir:Code",
    },
  },
  "habit-tracker": {
    type: "habit-tracker",
    titleKey: "settings.optHabitTracker",
    defaultTitleEn: "Habit & Wellness Tracker",
    defaultTitleTh: "ติดตามนิสัยและสุขภาพ",
    filePrefix: "HabitTracker",
    icon: "lucide:Activity",
    iconColor: "#10b981",
    tags: ["habits"],
    icons: {
      lucide: "lucide:Activity",
      tabler: "tabler:IconActivity",
      phosphor: "phosphor:Heartbeat",
      "phosphor-duotone": "phosphor-duotone:Heartbeat",
      remix: "remix:RiPulseLine",
      iconoir: "iconoir:Activity",
    },
  },
  "monthly-budget": {
    type: "monthly-budget",
    titleKey: "settings.optMonthlyBudget",
    defaultTitleEn: "Monthly Budget Planner",
    defaultTitleTh: "วางแผนการเงินประจำเดือน",
    filePrefix: "Budget",
    icon: "lucide:Wallet",
    iconColor: "#14b8a6",
    tags: ["budget", "finance"],
    icons: {
      lucide: "lucide:Wallet",
      tabler: "tabler:IconWallet",
      phosphor: "phosphor:Wallet",
      "phosphor-duotone": "phosphor-duotone:Wallet",
      remix: "remix:RiWallet3Line",
      iconoir: "iconoir:Wallet",
    },
  },
  "travel-itinerary": {
    type: "travel-itinerary",
    titleKey: "settings.optTravelItinerary",
    defaultTitleEn: "Travel Itinerary",
    defaultTitleTh: "แผนการท่องเที่ยว",
    filePrefix: "Trip",
    icon: "lucide:Compass",
    iconColor: "#06b6d4",
    tags: ["travel"],
    icons: {
      lucide: "lucide:Compass",
      tabler: "tabler:IconCompass",
      phosphor: "phosphor:Compass",
      "phosphor-duotone": "phosphor-duotone:Compass",
      remix: "remix:RiCompass3Line",
      iconoir: "iconoir:Compass",
    },
  },
  invoice: {
    type: "invoice",
    titleKey: "settings.optHtmlInvoice",
    defaultTitleEn: "Invoice & Receipt",
    defaultTitleTh: "ใบแจ้งหนี้และใบเสร็จ",
    filePrefix: "Invoice",
    icon: "lucide:Receipt",
    iconColor: "#059669",
    icons: {
      lucide: "lucide:Receipt",
      tabler: "tabler:IconReceipt",
      phosphor: "phosphor:Receipt",
      "phosphor-duotone": "phosphor-duotone:Receipt",
      remix: "remix:RiBillLine",
      iconoir: "iconoir:Cash",
    },
  },
  "pricing-table": {
    type: "pricing-table",
    titleKey: "settings.optHtmlPricingTable",
    defaultTitleEn: "Pricing Plans Table",
    defaultTitleTh: "ตารางแพ็กเกจราคา",
    filePrefix: "Pricing",
    icon: "lucide:BadgePercent",
    iconColor: "#3b82f6",
    icons: {
      lucide: "lucide:BadgePercent",
      tabler: "tabler:IconDiscount2",
      phosphor: "phosphor:Tag",
      "phosphor-duotone": "phosphor-duotone:Tag",
      remix: "remix:RiDiscountPercentLine",
      iconoir: "iconoir:Percentage",
    },
  },
  "event-invite": {
    type: "event-invite",
    titleKey: "settings.optHtmlEventInvite",
    defaultTitleEn: "Event Invitation & RSVP",
    defaultTitleTh: "การ์ดเชิญและลงทะเบียน",
    filePrefix: "Event",
    icon: "lucide:Ticket",
    iconColor: "#ec4899",
    icons: {
      lucide: "lucide:Ticket",
      tabler: "tabler:IconTicket",
      phosphor: "phosphor:Ticket",
      "phosphor-duotone": "phosphor-duotone:Ticket",
      remix: "remix:RiTicket2Line",
      iconoir: "iconoir:SecurityPass",
    },
  },
  "restaurant-menu": {
    type: "restaurant-menu",
    titleKey: "settings.optHtmlRestaurantMenu",
    defaultTitleEn: "Restaurant & Cafe Menu",
    defaultTitleTh: "เมนูร้านอาหารและคาเฟ่",
    filePrefix: "Menu",
    icon: "lucide:Coffee",
    iconColor: "#d97706",
    icons: {
      lucide: "lucide:Coffee",
      tabler: "tabler:IconCoffee",
      phosphor: "phosphor:Coffee",
      "phosphor-duotone": "phosphor-duotone:Coffee",
      remix: "remix:RiCupLine",
      iconoir: "iconoir:CoffeeCup",
    },
  },
  "faq-page": {
    type: "faq-page",
    titleKey: "settings.optHtmlFaqPage",
    defaultTitleEn: "Help Center & FAQ",
    defaultTitleTh: "ศูนย์ช่วยเหลือและ FAQ",
    filePrefix: "FAQ",
    icon: "lucide:HelpCircle",
    iconColor: "#6366f1",
    icons: {
      lucide: "lucide:HelpCircle",
      tabler: "tabler:IconHelp",
      phosphor: "phosphor:Question",
      "phosphor-duotone": "phosphor-duotone:Question",
      remix: "remix:RiQuestionLine",
      iconoir: "iconoir:HelpCircle",
    },
  },
  "lecture-notes": {
    type: "lecture-notes",
    titleKey: "settings.optTxtLectureNotes",
    defaultTitleEn: "Lecture Notes",
    defaultTitleTh: "บันทึกเลกเชอร์",
    filePrefix: "Lecture",
    icon: "lucide:GraduationCap",
    iconColor: "#6366f1",
    icons: {
      lucide: "lucide:GraduationCap",
      tabler: "tabler:IconSchool",
      phosphor: "phosphor:GraduationCap",
      "phosphor-duotone": "phosphor-duotone:GraduationCap",
      remix: "remix:RiGraduationCapLine",
      iconoir: "iconoir:GraduationCap",
    },
  },
  "server-config": {
    type: "server-config",
    titleKey: "settings.optTxtServerConfig",
    defaultTitleEn: "Server Config",
    defaultTitleTh: "การตั้งค่าเซิร์ฟเวอร์",
    filePrefix: "ServerConfig",
    icon: "lucide:Server",
    iconColor: "#0ea5e9",
    icons: {
      lucide: "lucide:Server",
      tabler: "tabler:IconServer",
      phosphor: "phosphor:HardDrives",
      "phosphor-duotone": "phosphor-duotone:HardDrives",
      remix: "remix:RiServerLine",
      iconoir: "iconoir:Server",
    },
  },
  "incident-report": {
    type: "incident-report",
    titleKey: "settings.optTxtIncidentReport",
    defaultTitleEn: "Incident Postmortem",
    defaultTitleTh: "รายงานวิเคราะห์เหตุขัดข้อง",
    filePrefix: "Incident",
    icon: "lucide:AlertTriangle",
    iconColor: "#ef4444",
    icons: {
      lucide: "lucide:AlertTriangle",
      tabler: "tabler:IconAlertTriangle",
      phosphor: "phosphor:Warning",
      "phosphor-duotone": "phosphor-duotone:Warning",
      remix: "remix:RiAlertLine",
      iconoir: "iconoir:WarningTriangle",
    },
  },
  "shopping-list": {
    type: "shopping-list",
    titleKey: "settings.optTxtShoppingList",
    defaultTitleEn: "Shopping List",
    defaultTitleTh: "รายการซื้อของ",
    filePrefix: "Shopping",
    icon: "lucide:ShoppingCart",
    iconColor: "#10b981",
    icons: {
      lucide: "lucide:ShoppingCart",
      tabler: "tabler:IconShoppingCart",
      phosphor: "phosphor:ShoppingCart",
      "phosphor-duotone": "phosphor-duotone:ShoppingCart",
      remix: "remix:RiShoppingCartLine",
      iconoir: "iconoir:Cart",
    },
  },
  "recipe-txt": {
    type: "recipe-txt",
    titleKey: "settings.optTxtRecipe",
    defaultTitleEn: "Recipe",
    defaultTitleTh: "สูตรอาหาร",
    filePrefix: "Recipe",
    icon: "lucide:Utensils",
    iconColor: "#f59e0b",
    icons: {
      lucide: "lucide:Utensils",
      tabler: "tabler:IconToolsKitchen2",
      phosphor: "phosphor:CookingPot",
      "phosphor-duotone": "phosphor-duotone:CookingPot",
      remix: "remix:RiRestaurantLine",
      iconoir: "iconoir:Cutlery",
    },
  },
  "canvas-mindmap": {
    type: "canvas-mindmap",
    titleKey: "canvas.templateMindmapTitle",
    defaultTitleEn: "Mind Map Canvas",
    defaultTitleTh: "แผนผังความคิด",
    filePrefix: "MindMap",
    icon: "lucide:GitFork",
    iconColor: "#10b981",
    tags: ["canvas", "mindmap"],
    icons: {
      lucide: "lucide:GitFork",
      tabler: "tabler:IconGitFork",
      phosphor: "phosphor:GitFork",
      "phosphor-duotone": "phosphor-duotone:GitFork",
      remix: "remix:RiGitForkLine",
      iconoir: "iconoir:GitFork",
    },
  },
  "canvas-kanban": {
    type: "canvas-kanban",
    titleKey: "canvas.templateKanbanTitle",
    defaultTitleEn: "Kanban Board",
    defaultTitleTh: "กระดานคัมบัง",
    filePrefix: "Kanban",
    icon: "lucide:LayoutDashboard",
    iconColor: "#0ea5e9",
    tags: ["canvas", "kanban"],
    icons: {
      lucide: "lucide:LayoutDashboard",
      tabler: "tabler:IconLayoutGrid",
      phosphor: "phosphor:SquaresFour",
      "phosphor-duotone": "phosphor-duotone:SquaresFour",
      remix: "remix:RiDashboardLine",
      iconoir: "iconoir:ViewGrid",
    },
  },
  "canvas-flowchart": {
    type: "canvas-flowchart",
    titleKey: "canvas.templateFlowchartTitle",
    defaultTitleEn: "Process Flowchart",
    defaultTitleTh: "ผังกระบวนการ",
    filePrefix: "Flowchart",
    icon: "lucide:Workflow",
    iconColor: "#f59e0b",
    tags: ["canvas", "flowchart"],
    icons: {
      lucide: "lucide:Workflow",
      tabler: "tabler:IconGitBranch",
      phosphor: "phosphor:GitBranch",
      "phosphor-duotone": "phosphor-duotone:GitBranch",
      remix: "remix:RiNodeTree",
      iconoir: "iconoir:GitBranch",
    },
  },
  "canvas-study": {
    type: "canvas-study",
    titleKey: "canvas.templateStudyTitle",
    defaultTitleEn: "Study Concept Map",
    defaultTitleTh: "แผนผังสรุปบทเรียน",
    filePrefix: "StudyMap",
    icon: "lucide:GraduationCap",
    iconColor: "#8b5cf6",
    tags: ["canvas", "study"],
    icons: {
      lucide: "lucide:GraduationCap",
      tabler: "tabler:IconSchool",
      phosphor: "phosphor:GraduationCap",
      "phosphor-duotone": "phosphor-duotone:GraduationCap",
      remix: "remix:RiGraduationCapLine",
      iconoir: "iconoir:GraduationCap",
    },
  },
  "canvas-decision-tree": {
    type: "canvas-decision-tree",
    titleKey: "canvas.templateDecisionTreeTitle",
    defaultTitleEn: "Decision Flowchart",
    defaultTitleTh: "ผังการตัดสินใจ",
    filePrefix: "DecisionFlow",
    icon: "lucide:GitBranch",
    iconColor: "#f59e0b",
    tags: ["canvas", "flowchart"],
    icons: {
      lucide: "lucide:GitBranch",
      tabler: "tabler:IconGitBranch",
      phosphor: "phosphor:GitBranch",
      "phosphor-duotone": "phosphor-duotone:GitBranch",
      remix: "remix:RiGitBranchLine",
      iconoir: "iconoir:GitBranch",
    },
  },
  "canvas-system-arch": {
    type: "canvas-system-arch",
    titleKey: "canvas.templateSystemArchTitle",
    defaultTitleEn: "System Architecture",
    defaultTitleTh: "สถาปัตยกรรมระบบ",
    filePrefix: "SystemArch",
    icon: "lucide:Server",
    iconColor: "#0ea5e9",
    tags: ["canvas", "architecture"],
    icons: {
      lucide: "lucide:Server",
      tabler: "tabler:IconServer",
      phosphor: "phosphor:HardDrives",
      "phosphor-duotone": "phosphor-duotone:HardDrives",
      remix: "remix:RiServerLine",
      iconoir: "iconoir:Server",
    },
  },
  "canvas-user-flow": {
    type: "canvas-user-flow",
    titleKey: "canvas.templateUserFlowTitle",
    defaultTitleEn: "User Journey Flow",
    defaultTitleTh: "ผังเส้นทางผู้ใช้",
    filePrefix: "UserFlow",
    icon: "lucide:Compass",
    iconColor: "#ec4899",
    tags: ["canvas", "ux"],
    icons: {
      lucide: "lucide:Compass",
      tabler: "tabler:IconCompass",
      phosphor: "phosphor:Compass",
      "phosphor-duotone": "phosphor-duotone:Compass",
      remix: "remix:RiCompass3Line",
      iconoir: "iconoir:Compass",
    },
  },
  "canvas-swot": {
    type: "canvas-swot",
    titleKey: "canvas.templateSwotTitle",
    defaultTitleEn: "SWOT Analysis",
    defaultTitleTh: "วิเคราะห์ SWOT",
    filePrefix: "SWOT",
    icon: "lucide:Briefcase",
    iconColor: "#10b981",
    tags: ["canvas", "strategy"],
    icons: {
      lucide: "lucide:Briefcase",
      tabler: "tabler:IconBriefcase",
      phosphor: "phosphor:Briefcase",
      "phosphor-duotone": "phosphor-duotone:Briefcase",
      remix: "remix:RiBriefcaseLine",
      iconoir: "iconoir:Suitcase",
    },
  },
  "canvas-retro": {
    type: "canvas-retro",
    titleKey: "canvas.templateRetroTitle",
    defaultTitleEn: "Sprint Retrospective",
    defaultTitleTh: "บอร์ดทบทวนสปรินต์",
    filePrefix: "Retrospective",
    icon: "lucide:Users",
    iconColor: "#8b5cf6",
    tags: ["canvas", "agile"],
    icons: {
      lucide: "lucide:Users",
      tabler: "tabler:IconUsers",
      phosphor: "phosphor:Users",
      "phosphor-duotone": "phosphor-duotone:Users",
      remix: "remix:RiGroupLine",
      iconoir: "iconoir:Group",
    },
  },
  "canvas-roadmap": {
    type: "canvas-roadmap",
    titleKey: "canvas.templateRoadmapTitle",
    defaultTitleEn: "Product Roadmap",
    defaultTitleTh: "แผนงานผลิตภัณฑ์",
    filePrefix: "Roadmap",
    icon: "lucide:Rocket",
    iconColor: "#f43f5e",
    tags: ["canvas", "planning"],
    icons: {
      lucide: "lucide:Rocket",
      tabler: "tabler:IconRocket",
      phosphor: "phosphor:Rocket",
      "phosphor-duotone": "phosphor-duotone:Rocket",
      remix: "remix:RiRocketLine",
      iconoir: "iconoir:Rocket",
    },
  },
  "canvas-er-diagram": {
    type: "canvas-er-diagram",
    titleKey: "canvas.templateErDiagramTitle",
    defaultTitleEn: "Database ER Diagram",
    defaultTitleTh: "แผนภาพฐานข้อมูล ER",
    filePrefix: "ERDiagram",
    icon: "lucide:Database",
    iconColor: "#6366f1",
    tags: ["canvas", "database"],
    icons: {
      lucide: "lucide:Database",
      tabler: "tabler:IconDatabase",
      phosphor: "phosphor:Database",
      "phosphor-duotone": "phosphor-duotone:Database",
      remix: "remix:RiDatabase2Line",
      iconoir: "iconoir:Database",
    },
  },
  "canvas-weekly-planner": {
    type: "canvas-weekly-planner",
    titleKey: "canvas.templateWeeklyPlannerTitle",
    defaultTitleEn: "Weekly Visual Board",
    defaultTitleTh: "บอร์ดวางแผนรายสัปดาห์",
    filePrefix: "WeeklyBoard",
    icon: "lucide:CalendarCheck",
    iconColor: "#14b8a6",
    tags: ["canvas", "weekly"],
    icons: {
      lucide: "lucide:CalendarCheck",
      tabler: "tabler:IconCalendarStats",
      phosphor: "phosphor:CalendarCheck",
      "phosphor-duotone": "phosphor-duotone:CalendarCheck",
      remix: "remix:RiCalendarCheckLine",
      iconoir: "iconoir:CalendarCheck",
    },
  },
  blank: {
    type: "blank",
    titleKey: "templates.blankTitle",
    defaultTitleEn: "Blank Document",
    defaultTitleTh: "เอกสารเปล่า",
    filePrefix: "Note",
    icon: undefined,
    iconColor: undefined,
    icons: {
      lucide: "lucide:Plus",
      tabler: "tabler:IconPlus",
      phosphor: "phosphor:Plus",
      "phosphor-duotone": "phosphor-duotone:Plus",
      remix: "remix:RiAddLine",
      iconoir: "iconoir:Plus",
    },
  },
};

export function getNoteTemplateMetadata(templateType: NoteTemplateType): TemplateMetadata {
  return NOTE_TEMPLATE_METADATA[templateType] || NOTE_TEMPLATE_METADATA.blank;
}

export function getTemplateIcon(templateType: NoteTemplateType, pack: string = "lucide"): string | undefined {
  const meta = NOTE_TEMPLATE_METADATA[templateType];
  if (!meta) return undefined;
  const packKey: IconPackId = isIconPackId(pack) ? pack : "lucide";
  return meta.icons?.[packKey] || meta.icon;
}

export function getDefaultTemplateForExtension(
  settings?: {
    defaultTemplateMd?: NoteTemplateType;
    defaultTemplateTxt?: NoteTemplateType;
    defaultTemplateHtml?: NoteTemplateType;
    defaultTemplateCanvas?: NoteTemplateType;
    defaultNoteTemplate?: NoteTemplateType;
  },
  fileNameOrFormat?: string
): NoteTemplateType {
  if (!settings) return "blank";
  const name = (fileNameOrFormat || "").toLowerCase();
  if (name.endsWith(".txt") || name === "plain" || name === "txt") {
    return settings.defaultTemplateTxt || "blank";
  }
  if (name.endsWith(".html") || name.endsWith(".htm") || name === "html" || name === "htm") {
    return settings.defaultTemplateHtml || "blank";
  }
  if (name.endsWith(".js") || name.endsWith(".mjs") || name.endsWith(".cjs") || name === "javascript" || name === "js") {
    return "blank";
  }
  if (name.endsWith(".css") || name === "css") {
    return "blank";
  }
  if (name.endsWith(".canvas") || name === "canvas") {
    return settings.defaultTemplateCanvas || "blank";
  }
  return settings.defaultTemplateMd || settings.defaultNoteTemplate || "blank";
}

/**
 * Replaces or prepends the first H1 heading in a Markdown document with a new title,
 * safely preserving any YAML frontmatter block at the top.
 */
export function replaceFirstH1InMarkdown(markdown: string, newTitle: string): string {
  if (!markdown || !newTitle) return markdown;
  const h1Regex = /^(\s*(?:---[\s\S]*?---\s*)?)#\s+[^\n]+/m;
  if (h1Regex.test(markdown)) {
    return markdown.replace(h1Regex, (_match, frontmatter) => `${frontmatter}# ${newTitle}`);
  }
  const fmRegex = /^(\s*---[\s\S]*?---\s*)/;
  const fmMatch = fmRegex.exec(markdown);
  if (fmMatch) {
    return `${fmMatch[1]}# ${newTitle}\n\n${markdown.slice(fmMatch[1].length)}`;
  }
  return `# ${newTitle}\n\n${markdown}`;
}
