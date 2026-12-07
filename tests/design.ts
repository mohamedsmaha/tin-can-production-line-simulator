/* The user's two databases, written out of his own workbook: the design in one place.
 * Used by tests/schema_test.ts (the builders) and tests/schema_workbook_test.ts (the workbook). */

export const MACHINE_SHEET = "DataBase-Machine";
export const PROD_SHEET = "DataBase - Production Daily";

/** his design, written out exactly as he sent it: table order, column order, his spellings */
export const DESIGN: Record<string, [string, string[]][]> = {
  [MACHINE_SHEET]: [
    ["Machine", ["ID", "Machine Name", "Category", "Machine Type", "Task"]],
    ["Operating_Mode", ["ID", "Mode"]],
    ["Components", ["ID", "Machine ID", "Component Category ID", "Name", "الوصف"]],
    ["Component_Category", ["ID", "الوصف", "Category", "Responsible Department"]],
    ["Machine_IO_Specifications", ["ID", "Unit", "Frequency", "Name", "State", "Note", "Category", "Aggregation"]],
    ["Machine_Operational_IO", ["ID", "Spec ID", "Machine ID", "Max", "Min", "Rated", "Notes"]],
    ["Failure_Modes", ["ID", "Component ID", "Root Cause", "Kind", "Failure Mode", "Failure Effect"]],
    ["Corrective_Maintenance_Mode", ["ID", "Activity", "Failure Mode ID"]],
    ["Preventive_Maintenance_Mode", ["ID", "Frequency", "Frequency Unit", "Activity", "Component ID"]],
    ["Spare_Parts", ["ID", "Spare Part Name", "Category", "Description"]],
    ["Spare_Parts_Corrective_Maintenance", ["ID", "Corrective Maintenance ID", "Spare Part ID", "Quantity"]],
    ["Spare_Parts_Preventive_Maintenance", ["ID", "Preventive Maintenance ID", "Spare Part ID", "Quantity"]],
    ["Buffer_Master", ["Buffer ID", "UpStream Machine Name", "DownStream Machine Name", "Capacity", "Initial Quantity", "Minimum Level"]],
  ],
  [PROD_SHEET]: [
    ["Production_Day", ["ID", "Day", "Status"]],
    ["Production_Shifts", ["ID", "Name", "Start"]],
    ["Hours", ["ID", "Hour"]],
    ["Unit_Step", ["ID", "Day ID", "Shift ID", "Hour ID", "Start", "End"]],
    ["Production_Operating_Modes", ["ID", "Uni Step ID", "Machine ID", "Status", "Operating Mode ID"]],
    ["Production_Operational_IO", ["ID", "Unite Step ID", "Machine Operational ID", "Actual Value"]],
    ["Production_Corrective_Maintenance", ["ID", "Unite Step ID", "Failure Mode ID", "Failure Time", "Maintenace Start Time", "Maintenace End Time"]],
    ["Production_Preventive_Maintenance", ["ID", "Unite Step ID", "Preventive Maintenace Mode ID", "Start", "End"]],
    ["Failure_Log", ["ID", "Failure Mode ID", "Unit Step ID"]],
    ["Buffer_Log", ["ID", "Buffer ID", "Unite Step ID", "Input", "Output", "Current Level", "Available Space", "Buffer Status"]],
  ],
};
