/* Machine-independent data: component categories (used by the Components of every machine). */
import type { ComponentCategory } from "../Core/Types.ts";

export const COMPONENT_CATEGORIES: ComponentCategory[] = [
  { id: "CC-1", description: "مكونات ميكانيكية", category: "Mechanical", responsibleDepartment: "Mechanical Maintenance" },
  { id: "CC-2", description: "مكونات كهربائية", category: "Electrical", responsibleDepartment: "Electrical Maintenance" },
  { id: "CC-3", description: "مكونات تعمل بالهواء المضغوط", category: "Pneumatic", responsibleDepartment: "Pneumatic Maintenance" },
  { id: "CC-4", description: "مكونات تعمل بالضغط الهيدروليكي", category: "Hydraulic", responsibleDepartment: "Hydraulic Maintenance" },
  { id: "CC-5", description: "مكونات التحكم", category: "Control System", responsibleDepartment: "Automation & Control" },
  { id: "CC-6", description: "الحساسات وأجهزة القياس", category: "Sensors & Instrumentation", responsibleDepartment: "Instrumentation & Control" },
  { id: "CC-7", description: "مكونات نقل الحركة", category: "Drive System", responsibleDepartment: "Mechanical Maintenance" },
  { id: "CC-8", description: "مكونات نظام التفريغ والشفط", category: "Vacuum System", responsibleDepartment: "Pneumatic Maintenance" },
  { id: "CC-9", description: "مكونات الأمان والحماية", category: "Safety System", responsibleDepartment: "Safety & Maintenance" },
  { id: "CC-10", description: "مكونات التشحيم", category: "Lubrication System", responsibleDepartment: "Mechanical Maintenance" },
];
