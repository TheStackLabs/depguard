const enabled = process.env.NO_COLOR === undefined && process.stdout.isTTY !== false;

function wrap(code: number, resetCode: number): (text: string) => string {
  if (!enabled) return (text: string) => text;
  return (text: string) => `\x1b[${code}m${text}\x1b[${resetCode}m`;
}

export const bold = wrap(1, 22);
export const dim = wrap(2, 22);
export const red = wrap(31, 39);
export const green = wrap(32, 39);
export const yellow = wrap(33, 39);
export const blue = wrap(34, 39);
export const cyan = wrap(36, 39);
export const gray = wrap(90, 39);

export function disableColors(): void {
  // No-op: handled by NO_COLOR env check
}

export function gradeColor(grade: string): (text: string) => string {
  switch (grade) {
    case 'A': return green;
    case 'B': return blue;
    case 'C': return yellow;
    case 'D': return red;
    case 'F': return red;
    default: return gray;
  }
}

export function severityColor(severity: string): (text: string) => string {
  switch (severity) {
    case 'critical': return red;
    case 'warning': return yellow;
    case 'info': return gray;
    default: return gray;
  }
}
