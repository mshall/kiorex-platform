// The canonical dental and surgical icons (workspace _brand/icons/care-icons.ts, vendored into src/marketing) in the Lucide component form used across this app.
import { createLucideIcon } from "lucide-react";
import { SURGICAL_PATH, TOOTH_PATH } from "@/marketing/care-icons";

export const ToothIcon = createLucideIcon("tooth", [["path", { d: TOOTH_PATH, key: "tooth" }]]);
export const SurgicalIcon = createLucideIcon("surgical-care", [["path", { d: SURGICAL_PATH, key: "surgical" }]]);
