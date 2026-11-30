import type { CanvasDocument } from "./canvasTypes";
import { serializeCanvasDocument } from "./canvasSchema";

export type CanvasTemplateId =
  | "canvas-blank"
  | "canvas-mindmap"
  | "canvas-kanban"
  | "canvas-flowchart"
  | "canvas-study";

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
            x: 260,
            y: 40,
            width: 220,
            height: 84,
            shape: "pill",
            color: "4",
            text: isTh ? "**เริ่มต้น (Start)**\nรับคำขอจากผู้ใช้" : "**Start**\nReceive user request",
          },
          {
            id: "fc-check",
            type: "text",
            x: 240,
            y: 190,
            width: 260,
            height: 110,
            shape: "rect",
            color: "3",
            text: isTh ? "### ตรวจสอบเงื่อนไข\nข้อมูลครบถ้วนหรือไม่?" : "### Validate Input\nAre all parameters valid?",
          },
          {
            id: "fc-ok",
            type: "text",
            x: 60,
            y: 380,
            width: 240,
            height: 110,
            color: "5",
            text: isTh ? "### ดำเนินการสำเร็จ\nบันทึกผลลัพธ์และแจ้งเตือน" : "### Process & Save\nPersist data and notify",
          },
          {
            id: "fc-err",
            type: "text",
            x: 440,
            y: 380,
            width: 240,
            height: 110,
            color: "1",
            text: isTh ? "### แจ้งข้อผิดพลาด\nแสดงข้อความให้แก้ไขข้อมูล" : "### Handle Error\nShow validation feedback",
          },
        ],
        edges: [
          {
            id: "fc-e1",
            fromNode: "fc-start",
            fromSide: "bottom",
            toNode: "fc-check",
            toSide: "top",
            toEnd: "arrow",
            style: "step",
          },
          {
            id: "fc-e2",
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
            id: "fc-e3",
            fromNode: "fc-check",
            fromSide: "right",
            toNode: "fc-err",
            toSide: "top",
            toEnd: "arrow",
            color: "1",
            style: "step",
            label: isTh ? "ไม่ผ่าน" : "Invalid",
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
