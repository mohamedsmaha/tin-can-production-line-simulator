import { dirname, isAbsolute, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/* Every path of the project is resolved from the folder that holds this repository, never from the folder the run
   was started in: `node /some/where/main.ts` writes the report and the workbook into the repo's own output/, and
   reads Templates/ from the repo, whatever the current directory is. */
export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** an absolute path is kept as it is, a relative one ("./output/x.xlsm") is resolved from ROOT, and "" stays "" */
export const at = (p: string): string => (!p ? "" : isAbsolute(p) ? p : resolve(ROOT, p));
