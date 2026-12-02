import type { CanvasDocument } from "./canvasTypes";
import { serializeCanvasDocument } from "./canvasSchema";

export type CanvasTemplateId =
  | "canvas-blank"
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
  | "canvas-weekly-planner";

export const CANVAS_STARTER_TEMPLATE_IDS: readonly Exclude<CanvasTemplateId, "canvas-blank">[] = [
  "canvas-mindmap",
  "canvas-kanban",
  "canvas-flowchart",
  "canvas-study",
  "canvas-decision-tree",
  "canvas-system-arch",
  "canvas-user-flow",
  "canvas-swot",
  "canvas-retro",
  "canvas-roadmap",
  "canvas-er-diagram",
  "canvas-weekly-planner",
] as const;

const CANVAS_TEMPLATE_ID_SET = new Set<string>(CANVAS_STARTER_TEMPLATE_IDS);

export function isCanvasStarterTemplateId(id: string): id is Exclude<CanvasTemplateId, "canvas-blank"> {
  return CANVAS_TEMPLATE_ID_SET.has(id);
}

/**
 * Generates localized starter JSON Canvas 1.0 templates.
 */
export function getCanvasTemplateDocument(
  templateId: CanvasTemplateId,
  lang: "en" | "th" = "en"
): CanvasDocument {
  const isTh = lang === "th";

  switch (templateId) {
    case "canvas-mindmap":
      return {
        nodes: [
          {
            id: "mm-center",
            type: "text",
            x: 340,
            y: 240,
            width: 260,
            height: 120,
            color: "4",
            text: isTh
              ? "# หัวข้อหลัก\nสรุปแก่นความคิดหรือเป้าหมายสำคัญไว้ตรงกลาง"
              : "# Core Topic\nSummarize the central theme or objective here.",
          },
          {
            id: "mm-branch-1",
            type: "text",
            x: 20,
            y: 80,
            width: 240,
            height: 130,
            color: "5",
            textAlign: "left",
            verticalAlign: "top",
            text: isTh
              ? "## ประเด็นที่ 1: ปัญหาและบริบท\n- จุดสำคัญที่ต้องคำนึง\n- ข้อมูลอ้างอิง"
              : "## Branch 1: Context\n- Key constraints\n- Background notes",
          },
          {
            id: "mm-branch-2",
            type: "text",
            x: 680,
            y: 80,
            width: 240,
            height: 130,
            color: "6",
            textAlign: "left",
            verticalAlign: "top",
            text: isTh
              ? "## ประเด็นที่ 2: ไอเดียต่อยอด\n- แนวทางหลัก\n- ทางเลือกสำรอง"
              : "## Branch 2: Ideas\n- Primary approach\n- Alternative option",
          },
          {
            id: "mm-branch-3",
            type: "text",
            x: 20,
            y: 410,
            width: 240,
            height: 130,
            color: "3",
            textAlign: "left",
            verticalAlign: "top",
            text: isTh
              ? "## ประเด็นที่ 3: ทรัพยากร\n- เครื่องมือที่ใช้\n- คนที่เกี่ยวข้อง"
              : "## Branch 3: Resources\n- Required tools\n- Stakeholders",
          },
          {
            id: "mm-branch-4",
            type: "text",
            x: 680,
            y: 410,
            width: 240,
            height: 130,
            color: "2",
            textAlign: "left",
            verticalAlign: "top",
            text: isTh
              ? "## ประเด็นที่ 4: ขั้นตอนถัดไป\n- [ ] ทดลองต้นแบบ\n- [ ] สรุปผล"
              : "## Branch 4: Next Steps\n- [ ] Build prototype\n- [ ] Review results",
          },
        ],
        edges: [
          { id: "mm-e1", fromNode: "mm-center", fromSide: "left", toNode: "mm-branch-1", toSide: "right", toEnd: "arrow", color: "5" },
          { id: "mm-e2", fromNode: "mm-center", fromSide: "right", toNode: "mm-branch-2", toSide: "left", toEnd: "arrow", color: "6" },
          { id: "mm-e3", fromNode: "mm-center", fromSide: "left", toNode: "mm-branch-3", toSide: "right", toEnd: "arrow", color: "3" },
          { id: "mm-e4", fromNode: "mm-center", fromSide: "right", toNode: "mm-branch-4", toSide: "left", toEnd: "arrow", color: "2" },
        ],
      };

    case "canvas-kanban":
      return {
        nodes: [
          {
            id: "kb-grp-todo",
            type: "group",
            x: 40,
            y: 40,
            width: 300,
            height: 460,
            color: "2",
            label: isTh ? "รอดำเนินการ (To Do)" : "To Do",
          },
          {
            id: "kb-grp-doing",
            type: "group",
            x: 380,
            y: 40,
            width: 300,
            height: 460,
            color: "5",
            label: isTh ? "กำลังทำ (In Progress)" : "In Progress",
          },
          {
            id: "kb-grp-done",
            type: "group",
            x: 720,
            y: 40,
            width: 300,
            height: 460,
            color: "4",
            label: isTh ? "เสร็จแล้ว (Done)" : "Done",
          },
          {
            id: "kb-c1",
            type: "text",
            x: 64,
            y: 96,
            width: 252,
            height: 130,
            shape: "sticky",
            color: "3",
            textAlign: "left",
            verticalAlign: "top",
            text: isTh
              ? "### วางโครงสร้างข้อมูล\n- ออกแบบ Schema\n- ตรวจ Edge cases"
              : "### Define Data Schema\n- Draft entities\n- Verify edge cases",
          },
          {
            id: "kb-c2",
            type: "text",
            x: 64,
            y: 250,
            width: 252,
            height: 120,
            textAlign: "left",
            verticalAlign: "top",
            text: isTh
              ? "### เขียนเอกสารประกอบ\n- อัปเดตคู่มือผู้ใช้"
              : "### Update Documentation\n- Write user guide",
          },
          {
            id: "kb-c3",
            type: "text",
            x: 404,
            y: 96,
            width: 252,
            height: 140,
            color: "5",
            textAlign: "left",
            verticalAlign: "top",
            text: isTh
              ? "### พัฒนาส่วนติดต่อผู้ใช้\n- [x] Layout หลัก\n- [ ] ทดสอบบนจอแคบ"
              : "### Build Core UI\n- [x] Main layout\n- [ ] Responsive check",
          },
          {
            id: "kb-c4",
            type: "text",
            x: 744,
            y: 96,
            width: 252,
            height: 120,
            color: "4",
            textAlign: "left",
            verticalAlign: "top",
            text: isTh
              ? "### ตั้งค่าโปรเจกต์เริ่มต้น\n- [x] เตรียม Workspace เรียบร้อย"
              : "### Project Kickoff\n- [x] Workspace initialized",
          },
        ],
        edges: [
          {
            id: "kb-e1",
            fromNode: "kb-grp-todo",
            fromSide: "right",
            toNode: "kb-grp-doing",
            toSide: "left",
            toEnd: "arrow",
            dashed: true,
          },
          {
            id: "kb-e2",
            fromNode: "kb-grp-doing",
            fromSide: "right",
            toNode: "kb-grp-done",
            toSide: "left",
            toEnd: "arrow",
            dashed: true,
          },
        ],
      };

    case "canvas-flowchart":
      return {
        nodes: [
          {
            id: "fc-start",
            type: "text",
            x: 330,
            y: 20,
            width: 200,
            height: 68,
            shape: "pill",
            color: "4",
            text: isTh ? "**เริ่มต้น (Start)**" : "**Start**",
          },
          {
            id: "fc-input",
            type: "text",
            x: 310,
            y: 136,
            width: 240,
            height: 84,
            shape: "parallelogram",
            color: "5",
            text: isTh ? "**รับข้อมูลคำขอ**\nฟอร์ม / API Payload" : "**Receive Input**\nForm / API Payload",
          },
          {
            id: "fc-check",
            type: "text",
            x: 320,
            y: 270,
            width: 220,
            height: 140,
            shape: "diamond",
            color: "3",
            text: isTh ? "**ข้อมูลครบถ้วน?**" : "**Valid Input?**",
          },
          {
            id: "fc-ok",
            type: "text",
            x: 60,
            y: 458,
            width: 220,
            height: 88,
            shape: "rect",
            color: "5",
            text: isTh ? "**ประมวลผลคำสั่ง**\nตรวจสอบสิทธิ์และคำนวณ" : "**Process Request**\nAuthorize & compute",
          },
          {
            id: "fc-db",
            type: "text",
            x: 80,
            y: 600,
            width: 180,
            height: 120,
            shape: "cylinder",
            color: "6",
            text: isTh ? "**ฐานข้อมูล**\nบันทึกผลลัพธ์" : "**Database**\nPersist record",
          },
          {
            id: "fc-err",
            type: "text",
            x: 580,
            y: 452,
            width: 220,
            height: 112,
            shape: "document",
            color: "1",
            text: isTh ? "**แจ้งข้อผิดพลาด**\nบันทึก Log และส่งข้อความ" : "**Error Report**\nLog & return feedback",
          },
          {
            id: "fc-end",
            type: "text",
            x: 330,
            y: 626,
            width: 200,
            height: 68,
            shape: "pill",
            color: "4",
            text: isTh ? "**เสร็จสิ้น (End)**" : "**End**",
          },
        ],
        edges: [
          {
            id: "fc-e1",
            fromNode: "fc-start",
            fromSide: "bottom",
            toNode: "fc-input",
            toSide: "top",
            toEnd: "arrow",
            style: "step",
          },
          {
            id: "fc-e2",
            fromNode: "fc-input",
            fromSide: "bottom",
            toNode: "fc-check",
            toSide: "top",
            toEnd: "arrow",
            style: "step",
          },
          {
            id: "fc-e3",
            fromNode: "fc-check",
            fromSide: "left",
            toNode: "fc-ok",
            toSide: "top",
            toEnd: "arrow",
            color: "4",
            style: "step",
            label: isTh ? "ผ่าน" : "Valid",
          },
          {
            id: "fc-e4",
            fromNode: "fc-check",
            fromSide: "right",
            toNode: "fc-err",
            toSide: "top",
            toEnd: "arrow",
            color: "1",
            style: "step",
            label: isTh ? "ไม่ผ่าน" : "Invalid",
          },
          {
            id: "fc-e5",
            fromNode: "fc-ok",
            fromSide: "bottom",
            toNode: "fc-db",
            toSide: "top",
            toEnd: "arrow",
            color: "6",
            style: "step",
          },
          {
            id: "fc-e6",
            fromNode: "fc-db",
            fromSide: "right",
            toNode: "fc-end",
            toSide: "left",
            toEnd: "arrow",
            color: "4",
            style: "step",
          },
          {
            id: "fc-e7",
            fromNode: "fc-err",
            fromSide: "bottom",
            toNode: "fc-end",
            toSide: "right",
            toEnd: "arrow",
            color: "1",
            style: "step",
            dashed: true,
          },
        ],
      };

    case "canvas-decision-tree":
      return {
        nodes: [
          {
            id: "dt-start",
            type: "text",
            x: 420,
            y: 20,
            width: 240,
            height: 70,
            shape: "pill",
            color: "5",
            text: isTh ? "**ข้อเสนอใหม่ / งานใหม่**" : "**New Proposal / Request**",
          },
          {
            id: "dt-q1",
            type: "text",
            x: 420,
            y: 140,
            width: 240,
            height: 144,
            shape: "diamond",
            color: "3",
            text: isTh ? "**ตรงเป้าหมายหลัก?**" : "**Aligned with Goals?**",
          },
          {
            id: "dt-q2",
            type: "text",
            x: 180,
            y: 344,
            width: 240,
            height: 144,
            shape: "diamond",
            color: "2",
            text: isTh ? "**เร่งด่วน / กระทบสูง?**" : "**High Impact & Urgent?**",
          },
          {
            id: "dt-prep",
            type: "text",
            x: 10,
            y: 556,
            width: 210,
            height: 96,
            shape: "hexagon",
            color: "4",
            text: isTh ? "**เตรียมแผนด่วน**\nจัดทีมและลงมือทันที" : "**Fast-Track Prep**\nAssign team & start",
          },
          {
            id: "dt-backlog",
            type: "text",
            x: 440,
            y: 560,
            width: 210,
            height: 88,
            shape: "rect",
            color: "5",
            text: isTh ? "**จัดลง Backlog**\nวางคิวในรอบถัดไป" : "**Schedule in Backlog**\nPlan for next cycle",
          },
          {
            id: "dt-archive",
            type: "text",
            x: 700,
            y: 360,
            width: 220,
            height: 112,
            shape: "document",
            color: "1",
            text: isTh ? "**บันทึกเหตุผลและปิด**\nเก็บไว้ทบทวนภายหลัง" : "**Log & Archive**\nDocument rationale",
          },
        ],
        edges: [
          {
            id: "dt-e1",
            fromNode: "dt-start",
            fromSide: "bottom",
            toNode: "dt-q1",
            toSide: "top",
            toEnd: "arrow",
            style: "step",
          },
          {
            id: "dt-e2",
            fromNode: "dt-q1",
            fromSide: "left",
            toNode: "dt-q2",
            toSide: "top",
            toEnd: "arrow",
            color: "4",
            style: "step",
            label: isTh ? "ใช่" : "Yes",
          },
          {
            id: "dt-e3",
            fromNode: "dt-q1",
            fromSide: "right",
            toNode: "dt-archive",
            toSide: "top",
            toEnd: "arrow",
            color: "1",
            style: "step",
            label: isTh ? "ไม่ใช่" : "No",
          },
          {
            id: "dt-e4",
            fromNode: "dt-q2",
            fromSide: "left",
            toNode: "dt-prep",
            toSide: "top",
            toEnd: "arrow",
            color: "4",
            style: "step",
            label: isTh ? "เร่งด่วน" : "Yes",
          },
          {
            id: "dt-e5",
            fromNode: "dt-q2",
            fromSide: "right",
            toNode: "dt-backlog",
            toSide: "top",
            toEnd: "arrow",
            color: "5",
            style: "step",
            label: isTh ? "รอได้" : "Later",
          },
        ],
      };

    case "canvas-system-arch":
      return {
        nodes: [
          {
            id: "sa-grp-backend",
            type: "group",
            x: 340,
            y: 40,
            width: 560,
            height: 430,
            color: "5",
            label: isTh ? "บริการหลังบ้าน (Backend Cluster)" : "Backend Services",
          },
          {
            id: "sa-client",
            type: "text",
            x: 30,
            y: 184,
            width: 230,
            height: 132,
            shape: "cloud",
            color: "5",
            text: isTh ? "**Web / Mobile Client**\nCDN & Edge Cache" : "**Web / Mobile Client**\nCDN & Edge Cache",
          },
          {
            id: "sa-gw",
            type: "text",
            x: 376,
            y: 202,
            width: 210,
            height: 96,
            shape: "hexagon",
            color: "3",
            text: isTh ? "**API Gateway**\nAuth & Rate Limit" : "**API Gateway**\nAuth & Rate Limit",
          },
          {
            id: "sa-api",
            type: "text",
            x: 650,
            y: 100,
            width: 220,
            height: 92,
            shape: "rect",
            color: "4",
            text: isTh ? "**Core API Service**\nBusiness Logic" : "**Core API Service**\nBusiness Logic",
          },
          {
            id: "sa-worker",
            type: "text",
            x: 650,
            y: 310,
            width: 220,
            height: 92,
            shape: "rect",
            color: "2",
            text: isTh ? "**Async Worker**\nJobs & Webhooks" : "**Async Worker**\nJobs & Webhooks",
          },
          {
            id: "sa-db",
            type: "text",
            x: 970,
            y: 80,
            width: 185,
            height: 130,
            shape: "cylinder",
            color: "6",
            text: isTh ? "**PostgreSQL**\nฐานข้อมูลหลัก" : "**PostgreSQL**\nPrimary DB",
          },
          {
            id: "sa-cache",
            type: "text",
            x: 970,
            y: 290,
            width: 185,
            height: 126,
            shape: "cylinder",
            color: "1",
            text: isTh ? "**Redis Cache**\nQueue & Session" : "**Redis Cache**\nQueue & Session",
          },
        ],
        edges: [
          {
            id: "sa-e1",
            fromNode: "sa-client",
            fromSide: "right",
            toNode: "sa-gw",
            toSide: "left",
            fromEnd: "arrow",
            toEnd: "arrow",
            color: "5",
            label: "HTTPS",
          },
          {
            id: "sa-e2",
            fromNode: "sa-gw",
            fromSide: "right",
            toNode: "sa-api",
            toSide: "left",
            toEnd: "arrow",
            color: "4",
            style: "step",
          },
          {
            id: "sa-e3",
            fromNode: "sa-gw",
            fromSide: "right",
            toNode: "sa-worker",
            toSide: "left",
            toEnd: "arrow",
            color: "2",
            style: "step",
            dashed: true,
          },
          {
            id: "sa-e4",
            fromNode: "sa-api",
            fromSide: "right",
            toNode: "sa-db",
            toSide: "left",
            fromEnd: "arrow",
            toEnd: "arrow",
            color: "6",
            label: "SQL",
          },
          {
            id: "sa-e5",
            fromNode: "sa-api",
            fromSide: "bottom",
            toNode: "sa-cache",
            toSide: "top",
            toEnd: "arrow",
            color: "1",
            style: "step",
          },
          {
            id: "sa-e6",
            fromNode: "sa-worker",
            fromSide: "right",
            toNode: "sa-cache",
            toSide: "left",
            fromEnd: "arrow",
            toEnd: "arrow",
            color: "1",
            label: "Queue",
          },
        ],
      };

    case "canvas-user-flow":
      return {
        nodes: [
          {
            id: "uf-grp-acq",
            type: "group",
            x: 30,
            y: 40,
            width: 520,
            height: 420,
            color: "6",
            label: isTh ? "ขั้นที่ 1: เข้าสู่ระบบและรับผู้ใช้" : "Phase 1: Discovery & Auth",
          },
          {
            id: "uf-grp-act",
            type: "group",
            x: 600,
            y: 40,
            width: 520,
            height: 420,
            color: "4",
            label: isTh ? "ขั้นที่ 2: เริ่มต้นใช้งานจริง" : "Phase 2: Activation",
          },
          {
            id: "uf-landing",
            type: "text",
            x: 60,
            y: 212,
            width: 190,
            height: 76,
            shape: "pill",
            color: "6",
            text: isTh ? "**หน้าแรก (Landing)**" : "**Landing Page**",
          },
          {
            id: "uf-auth",
            type: "text",
            x: 300,
            y: 182,
            width: 220,
            height: 136,
            shape: "diamond",
            color: "3",
            text: isTh ? "**มีบัญชีแล้ว?**" : "**Has Account?**",
          },
          {
            id: "uf-onboard",
            type: "text",
            x: 635,
            y: 80,
            width: 210,
            height: 88,
            shape: "rect",
            color: "2",
            text: isTh ? "**ตั้งค่าเริ่มต้น**\nเลือกพื้นที่ทำงาน" : "**Setup Wizard**\nCreate workspace",
          },
          {
            id: "uf-dashboard",
            type: "text",
            x: 635,
            y: 332,
            width: 210,
            height: 88,
            shape: "rect",
            color: "5",
            text: isTh ? "**หน้าแดชบอร์ด**\nเปิดโปรเจกต์ล่าสุด" : "**Dashboard**\nResume recent work",
          },
          {
            id: "uf-goal",
            type: "text",
            x: 905,
            y: 212,
            width: 185,
            height: 76,
            shape: "pill",
            color: "4",
            text: isTh ? "**สร้างงานแรกสำเร็จ**" : "**First Value Goal**",
          },
        ],
        edges: [
          {
            id: "uf-e1",
            fromNode: "uf-landing",
            fromSide: "right",
            toNode: "uf-auth",
            toSide: "left",
            toEnd: "arrow",
            color: "6",
          },
          {
            id: "uf-e2",
            fromNode: "uf-auth",
            fromSide: "top",
            toNode: "uf-onboard",
            toSide: "left",
            toEnd: "arrow",
            color: "2",
            style: "step",
            label: isTh ? "ผู้ใช้ใหม่" : "New User",
          },
          {
            id: "uf-e3",
            fromNode: "uf-auth",
            fromSide: "bottom",
            toNode: "uf-dashboard",
            toSide: "left",
            toEnd: "arrow",
            color: "5",
            style: "step",
            label: isTh ? "มีบัญชีแล้ว" : "Returning",
          },
          {
            id: "uf-e4",
            fromNode: "uf-onboard",
            fromSide: "right",
            toNode: "uf-goal",
            toSide: "top",
            toEnd: "arrow",
            color: "4",
            style: "step",
          },
          {
            id: "uf-e5",
            fromNode: "uf-dashboard",
            fromSide: "right",
            toNode: "uf-goal",
            toSide: "bottom",
            toEnd: "arrow",
            color: "4",
            style: "step",
          },
        ],
      };

    case "canvas-swot":
      return {
        nodes: [
          {
            id: "sw-s",
            type: "group",
            x: 40,
            y: 40,
            width: 420,
            height: 250,
            color: "4",
            label: isTh ? "จุดแข็ง (Strengths)" : "Strengths",
          },
          {
            id: "sw-w",
            type: "group",
            x: 500,
            y: 40,
            width: 420,
            height: 250,
            color: "2",
            label: isTh ? "จุดอ่อน (Weaknesses)" : "Weaknesses",
          },
          {
            id: "sw-o",
            type: "group",
            x: 40,
            y: 340,
            width: 420,
            height: 250,
            color: "5",
            label: isTh ? "โอกาส (Opportunities)" : "Opportunities",
          },
          {
            id: "sw-t",
            type: "group",
            x: 500,
            y: 340,
            width: 420,
            height: 250,
            color: "1",
            label: isTh ? "อุปสรรค (Threats)" : "Threats",
          },
          {
            id: "sw-s1",
            type: "text",
            x: 64,
            y: 72,
            width: 372,
            height: 186,
            color: "4",
            textAlign: "left",
            verticalAlign: "top",
            text: isTh
              ? "### ข้อได้เปรียบภายใน\n- ทีมมีความเชี่ยวชาญเฉพาะทาง\n- ต้นทุนการดำเนินงานคล่องตัว\n- ประสบการณ์ผู้ใช้โดดเด่น"
              : "### Internal Advantages\n- Strong domain expertise\n- Lean operational agility\n- Distinct user experience",
          },
          {
            id: "sw-w1",
            type: "text",
            x: 524,
            y: 72,
            width: 372,
            height: 186,
            color: "2",
            textAlign: "left",
            verticalAlign: "top",
            text: isTh
              ? "### ข้อจำกัดที่ต้องพัฒนา\n- ทรัพยากรด้านการตลาดยังจำกัด\n- ระบบอัตโนมัติบางส่วนยังไม่ครบ\n- ต้องเพิ่มเอกสารและ Onboarding"
              : "### Internal Gaps\n- Limited marketing bandwidth\n- Manual workflows to automate\n- Onboarding docs need polish",
          },
          {
            id: "sw-o1",
            type: "text",
            x: 64,
            y: 372,
            width: 372,
            height: 186,
            color: "5",
            textAlign: "left",
            verticalAlign: "top",
            text: isTh
              ? "### แนวโน้มเชิงบวกภายนอก\n- ตลาดให้ความสำคัญกับ Local-first\n- ความร่วมมือกับพาร์ทเนอร์ใหม่\n- ขยายฐานผู้ใช้ผ่านคอมมูนิตี้"
              : "### External Tailwinds\n- Growing demand for local-first tools\n- Strategic ecosystem partnerships\n- Organic community advocacy",
          },
          {
            id: "sw-t1",
            type: "text",
            x: 524,
            y: 372,
            width: 372,
            height: 186,
            color: "1",
            textAlign: "left",
            verticalAlign: "top",
            text: isTh
              ? "### ความเสี่ยงที่ต้องเฝ้าระวัง\n- คู่แข่งรายใหญ่เพิ่มฟีเจอร์คล้ายกัน\n- การเปลี่ยนแปลงนโยบายแพลตฟอร์ม\n- ความคาดหวังของผู้ใช้ที่สูงขึ้น"
              : "### External Risks\n- Incumbent competitors copying features\n- Platform policy shifts\n- Rising customer expectations",
          },
        ],
        edges: [],
      };

    case "canvas-retro":
      return {
        nodes: [
          {
            id: "rt-good",
            type: "group",
            x: 40,
            y: 40,
            width: 310,
            height: 440,
            color: "4",
            label: isTh ? "สิ่งที่ทำได้ดี (Went Well)" : "What Went Well",
          },
          {
            id: "rt-improve",
            type: "group",
            x: 390,
            y: 40,
            width: 310,
            height: 440,
            color: "2",
            label: isTh ? "สิ่งที่ควรปรับปรุง (To Improve)" : "To Improve",
          },
          {
            id: "rt-actions",
            type: "group",
            x: 740,
            y: 40,
            width: 310,
            height: 440,
            color: "6",
            label: isTh ? "แผนลงมือทำ (Action Items)" : "Action Items",
          },
          {
            id: "rt-g1",
            type: "text",
            x: 64,
            y: 80,
            width: 262,
            height: 150,
            shape: "sticky",
            color: "4",
            textAlign: "left",
            verticalAlign: "top",
            text: isTh
              ? "### ส่งมอบฟีเจอร์ตรงเวลา\n- ลดบั๊กสำคัญก่อนปล่อยเวอร์ชัน\n- ทีมรีวิวโค้ดรวดเร็วขึ้น"
              : "### Shipped on Schedule\n- Zero critical regressions\n- Fast peer code reviews",
          },
          {
            id: "rt-g2",
            type: "text",
            x: 64,
            y: 256,
            width: 262,
            height: 130,
            shape: "sticky",
            color: "3",
            textAlign: "left",
            verticalAlign: "top",
            text: isTh
              ? "### การสื่อสารชัดเจน\n- Daily standup กระชับตรงประเด็น"
              : "### Clear Alignment\n- Focused daily standups",
          },
          {
            id: "rt-i1",
            type: "text",
            x: 414,
            y: 80,
            width: 262,
            height: 150,
            shape: "sticky",
            color: "2",
            textAlign: "left",
            verticalAlign: "top",
            text: isTh
              ? "### ขอบเขตงานเปลี่ยนกลางรอบ\n- มีงานแทรกที่ไม่ได้ประเมินเวลาไว้"
              : "### Mid-Sprint Scope Creep\n- Unestimated tasks entered mid-cycle",
          },
          {
            id: "rt-i2",
            type: "text",
            x: 414,
            y: 256,
            width: 262,
            height: 130,
            shape: "sticky",
            color: "1",
            textAlign: "left",
            verticalAlign: "top",
            text: isTh
              ? "### การทดสอบอัตโนมัติ\n- ควรเพิ่มเทสต์ก่อนเปิด PR"
              : "### Test Coverage\n- Add regression tests before PRs",
          },
          {
            id: "rt-a1",
            type: "text",
            x: 764,
            y: 80,
            width: 262,
            height: 170,
            color: "6",
            textAlign: "left",
            verticalAlign: "top",
            text: isTh
              ? "### สิ่งที่จะทำในสปรินต์หน้า\n- [ ] ล็อก Scope ก่อนเริ่มสปรินต์\n- [ ] เพิ่ม Checklist ก่อนปล่อยงาน\n- [ ] แบ่งเวลาจัดการ Tech Debt 15%"
              : "### Next Sprint Commitments\n- [ ] Lock scope at kickoff\n- [ ] Add pre-release checklist\n- [ ] Reserve 15% for tech debt",
          },
        ],
        edges: [
          {
            id: "rt-e1",
            fromNode: "rt-i1",
            fromSide: "right",
            toNode: "rt-a1",
            toSide: "left",
            toEnd: "arrow",
            color: "6",
            dashed: true,
          },
        ],
      };

    case "canvas-roadmap":
      return {
        nodes: [
          {
            id: "rm-q1",
            type: "group",
            x: 40,
            y: 40,
            width: 310,
            height: 410,
            color: "4",
            label: isTh ? "Q1: วางรากฐาน (Foundation)" : "Q1: Foundation",
          },
          {
            id: "rm-q2",
            type: "group",
            x: 400,
            y: 40,
            width: 310,
            height: 410,
            color: "5",
            label: isTh ? "Q2: เติบโต (Growth)" : "Q2: Growth",
          },
          {
            id: "rm-q3",
            type: "group",
            x: 760,
            y: 40,
            width: 310,
            height: 410,
            color: "6",
            label: isTh ? "Q3: ขยายผล (Scale)" : "Q3: Scale",
          },
          {
            id: "rm-c1",
            type: "text",
            x: 64,
            y: 80,
            width: 262,
            height: 150,
            color: "4",
            textAlign: "left",
            verticalAlign: "top",
            text: isTh
              ? "### โครงสร้างหลัก v1.0\n- [x] สถาปัตยกรรมไฟล์และซิงก์\n- [x] ชุด UI พื้นฐานครบถ้วน"
              : "### Core Platform v1.0\n- [x] Storage & sync foundation\n- [x] Design system complete",
          },
          {
            id: "rm-c2",
            type: "text",
            x: 64,
            y: 258,
            width: 262,
            height: 140,
            textAlign: "left",
            verticalAlign: "top",
            text: isTh
              ? "### Beta Feedback\n- [x] เปิดทดสอบกับผู้ใช้กลุ่มแรก"
              : "### Beta Launch\n- [x] Early-access user validation",
          },
          {
            id: "rm-c3",
            type: "text",
            x: 424,
            y: 80,
            width: 262,
            height: 155,
            color: "5",
            textAlign: "left",
            verticalAlign: "top",
            text: isTh
              ? "### ฟีเจอร์เพิ่มประสิทธิภาพ\n- [x] เทมเพลตและทางลัด\n- [ ] ค้นหาขั้นสูงและกราฟเชื่อมโยง"
              : "### Power Workflows\n- [x] Templates & shortcuts\n- [ ] Advanced search & graph",
          },
          {
            id: "rm-c4",
            type: "text",
            x: 424,
            y: 262,
            width: 262,
            height: 136,
            shape: "sticky",
            color: "3",
            textAlign: "left",
            verticalAlign: "top",
            text: isTh
              ? "### เป้าหมายไตรมาส 2\n- เพิ่มอัตราการใช้งานต่อเนื่อง 2x"
              : "### Q2 KPI Target\n- Double weekly active retention",
          },
          {
            id: "rm-c5",
            type: "text",
            x: 784,
            y: 80,
            width: 262,
            height: 165,
            color: "6",
            textAlign: "left",
            verticalAlign: "top",
            text: isTh
              ? "### ระบบนิเวศและปลั๊กอิน\n- [ ] ส่วนเสริมและ API สาธารณะ\n- [ ] การทำงานร่วมกันแบบเรียลไทม์"
              : "### Ecosystem & Plugins\n- [ ] Public extension API\n- [ ] Team collaboration suite",
          },
        ],
        edges: [
          {
            id: "rm-e1",
            fromNode: "rm-q1",
            fromSide: "right",
            toNode: "rm-q2",
            toSide: "left",
            toEnd: "arrow",
            color: "5",
          },
          {
            id: "rm-e2",
            fromNode: "rm-q2",
            fromSide: "right",
            toNode: "rm-q3",
            toSide: "left",
            toEnd: "arrow",
            color: "6",
          },
        ],
      };

    case "canvas-er-diagram":
      return {
        nodes: [
          {
            id: "er-users",
            type: "text",
            x: 40,
            y: 60,
            width: 250,
            height: 190,
            color: "5",
            textAlign: "left",
            verticalAlign: "top",
            text: isTh
              ? "### Users (ผู้ใช้)\n- **PK** `id: uuid`\n- `email: string` (unique)\n- `display_name: string`\n- `created_at: timestamp`"
              : "### Users\n- **PK** `id: uuid`\n- `email: string` (unique)\n- `display_name: string`\n- `created_at: timestamp`",
          },
          {
            id: "er-projects",
            type: "text",
            x: 380,
            y: 60,
            width: 260,
            height: 190,
            color: "4",
            textAlign: "left",
            verticalAlign: "top",
            text: isTh
              ? "### Projects (โปรเจกต์)\n- **PK** `id: uuid`\n- **FK** `owner_id -> Users.id`\n- `title: string`\n- `status: enum`"
              : "### Projects\n- **PK** `id: uuid`\n- **FK** `owner_id -> Users.id`\n- `title: string`\n- `status: enum`",
          },
          {
            id: "er-tasks",
            type: "text",
            x: 730,
            y: 60,
            width: 270,
            height: 205,
            color: "6",
            textAlign: "left",
            verticalAlign: "top",
            text: isTh
              ? "### Tasks (งาน)\n- **PK** `id: uuid`\n- **FK** `project_id -> Projects.id`\n- **FK** `assignee_id -> Users.id`\n- `title: string`\n- `completed: boolean`"
              : "### Tasks\n- **PK** `id: uuid`\n- **FK** `project_id -> Projects.id`\n- **FK** `assignee_id -> Users.id`\n- `title: string`\n- `completed: boolean`",
          },
          {
            id: "er-tags",
            type: "text",
            x: 380,
            y: 330,
            width: 260,
            height: 155,
            color: "3",
            textAlign: "left",
            verticalAlign: "top",
            text: isTh
              ? "### Tags (แท็ก)\n- **PK** `id: uuid`\n- `name: string`\n- `color: string`"
              : "### Tags\n- **PK** `id: uuid`\n- `name: string`\n- `color: string`",
          },
          {
            id: "er-storage",
            type: "text",
            x: 1090,
            y: 98,
            width: 190,
            height: 130,
            shape: "cylinder",
            color: "2",
            text: isTh ? "**Primary DB**\nPostgreSQL 16" : "**Primary DB**\nPostgreSQL 16",
          },
        ],
        edges: [
          {
            id: "er-e1",
            fromNode: "er-users",
            fromSide: "right",
            toNode: "er-projects",
            toSide: "left",
            toEnd: "arrow",
            color: "5",
            style: "step",
            label: "1 : N",
          },
          {
            id: "er-e2",
            fromNode: "er-projects",
            fromSide: "right",
            toNode: "er-tasks",
            toSide: "left",
            toEnd: "arrow",
            color: "4",
            style: "step",
            label: "1 : N",
          },
          {
            id: "er-e3",
            fromNode: "er-tasks",
            fromSide: "bottom",
            toNode: "er-tags",
            toSide: "right",
            fromEnd: "arrow",
            toEnd: "arrow",
            color: "3",
            style: "step",
            label: "N : M",
          },
          {
            id: "er-e4",
            fromNode: "er-tasks",
            fromSide: "right",
            toNode: "er-storage",
            toSide: "left",
            toEnd: "arrow",
            color: "2",
            dashed: true,
          },
        ],
      };

    case "canvas-weekly-planner":
      return {
        nodes: [
          {
            id: "wp-goal",
            type: "text",
            x: 40,
            y: 20,
            width: 960,
            height: 100,
            color: "4",
            text: isTh
              ? "# เป้าหมายหลักประจำสัปดาห์ (Weekly Focus)\nโฟกัส 3 เรื่องสำคัญที่สุดที่ต้องทำให้สำเร็จภายในวันศุกร์นี้"
              : "# Weekly Focus & North Star\nKeep attention locked on the 3 highest-leverage outcomes before Friday.",
          },
          {
            id: "wp-grp-top",
            type: "group",
            x: 40,
            y: 168,
            width: 300,
            height: 360,
            color: "1",
            label: isTh ? "งานสำคัญอันดับต้น (Top 3)" : "Top 3 Priorities",
          },
          {
            id: "wp-grp-sched",
            type: "group",
            x: 370,
            y: 168,
            width: 300,
            height: 360,
            color: "5",
            label: isTh ? "ตารางงานรายวัน (Mon–Fri)" : "Weekly Schedule",
          },
          {
            id: "wp-grp-ideas",
            type: "group",
            x: 700,
            y: 168,
            width: 300,
            height: 360,
            color: "3",
            label: isTh ? "โน้ตและไอเดีย (Parking Lot)" : "Notes & Ideas",
          },
          {
            id: "wp-c1",
            type: "text",
            x: 64,
            y: 208,
            width: 252,
            height: 220,
            color: "1",
            textAlign: "left",
            verticalAlign: "top",
            text: isTh
              ? "### ต้องเสร็จสัปดาห์นี้\n- [ ] สรุปแผนงานหลัก\n- [ ] ส่งมอบงานลูกค้า\n- [ ] ทบทวนงบประมาณ"
              : "### Must-Win Outcomes\n- [ ] Finalize core spec\n- [ ] Deliver client milestone\n- [ ] Review monthly metrics",
          },
          {
            id: "wp-c2",
            type: "text",
            x: 394,
            y: 208,
            width: 252,
            height: 260,
            color: "5",
            textAlign: "left",
            verticalAlign: "top",
            text: isTh
              ? "### ภาพรวมทั้งสัปดาห์\n- **จ.–อ.**: โฟกัสงาน Deep Work\n- **พ.**: ประชุมอัปเดตทีม\n- **พฤ.**: ทดสอบและเก็บรายละเอียด\n- **ศ.**: สรุปผลและวางแผนสัปดาห์หน้า"
              : "### Daily Rhythm\n- **Mon–Tue**: Deep work blocks\n- **Wed**: Team sync & reviews\n- **Thu**: Polish & QA pass\n- **Fri**: Weekly wrap-up",
          },
          {
            id: "wp-c3",
            type: "text",
            x: 724,
            y: 208,
            width: 252,
            height: 150,
            shape: "sticky",
            color: "3",
            textAlign: "left",
            verticalAlign: "top",
            text: isTh
              ? "### ไอเดียจดด่วน\n- บทความหรือลิงก์ที่อยากอ่านต่อ\n- สิ่งที่ต้องติดตามสัปดาห์หน้า"
              : "### Quick Captures\n- Reading & research links\n- Follow-ups for next week",
          },
        ],
        edges: [
          {
            id: "wp-e1",
            fromNode: "wp-goal",
            fromSide: "bottom",
            toNode: "wp-grp-top",
            toSide: "top",
            toEnd: "arrow",
            color: "4",
          },
          {
            id: "wp-e2",
            fromNode: "wp-goal",
            fromSide: "bottom",
            toNode: "wp-grp-sched",
            toSide: "top",
            toEnd: "arrow",
            color: "5",
          },
        ],
      };

    case "canvas-study":
      return {
        nodes: [
          {
            id: "st-grp",
            type: "group",
            x: 40,
            y: 40,
            width: 780,
            height: 440,
            color: "6",
            label: isTh ? "แผนผังสรุปบทเรียน (Study Map)" : "Concept & Study Map",
          },
          {
            id: "st-1",
            type: "text",
            x: 70,
            y: 95,
            width: 240,
            height: 160,
            color: "6",
            textAlign: "left",
            verticalAlign: "top",
            text: isTh
              ? "## คำถามสำคัญ (Cues)\n- ทำไมแนวคิดนี้จึงสำคัญ?\n- เชื่อมโยงกับเรื่องใดบ้าง?"
              : "## Key Questions (Cues)\n- Why does this concept matter?\n- How does it connect?",
          },
          {
            id: "st-2",
            type: "text",
            x: 350,
            y: 95,
            width: 440,
            height: 220,
            color: "5",
            textAlign: "left",
            verticalAlign: "top",
            text: isTh
              ? "## บันทึกเนื้อหาหลัก\n1. นิยามและหลักการพื้นฐาน\n2. ตัวอย่างการประยุกต์ใช้งานจริง\n3. ข้อควรระวังหรือข้อยกเว้น"
              : "## Core Notes\n1. Definition & fundamentals\n2. Real-world examples\n3. Caveats & exceptions",
          },
          {
            id: "st-3",
            type: "text",
            x: 70,
            y: 345,
            width: 720,
            height: 110,
            color: "4",
            textAlign: "left",
            verticalAlign: "top",
            text: isTh
              ? "## สรุปใจความสำคัญ (Summary)\nเขียนสรุปด้วยภาษาของตัวเองภายใน 2–3 ประโยค"
              : "## Summary\nDistill the key takeaways in your own words (2-3 sentences).",
          },
        ],
        edges: [
          { id: "st-e1", fromNode: "st-1", fromSide: "right", toNode: "st-2", toSide: "left", toEnd: "arrow", color: "6" },
          { id: "st-e2", fromNode: "st-2", fromSide: "bottom", toNode: "st-3", toSide: "top", toEnd: "arrow", color: "4" },
        ],
      };

    case "canvas-blank":
    default:
      return { nodes: [], edges: [] };
  }
}

export function getCanvasTemplateJson(
  templateId: CanvasTemplateId,
  lang: "en" | "th" = "en"
): string {
  return serializeCanvasDocument(getCanvasTemplateDocument(templateId, lang));
}
