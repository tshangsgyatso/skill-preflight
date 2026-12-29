const enabled = (): boolean => {
  if (process.env.NO_COLOR !== undefined && process.env.NO_COLOR !== "") {
    return false;
  }
  if (process.env.FORCE_COLOR === "0") {
    return false;
  }
  if (process.env.FORCE_COLOR) {
    return true;
  }
  return Boolean(process.stdout.isTTY);
};

function wrap(code: string, text: string): string {
  if (!enabled()) return text;
  return `\u001b[${code}m${text}\u001b[0m`;
}

export const color = {
  bold: (text: string) => wrap("1", text),
  dim: (text: string) => wrap("2", text),
  red: (text: string) => wrap("31", text),
  green: (text: string) => wrap("32", text),
  yellow: (text: string) => wrap("33", text),
  blue: (text: string) => wrap("34", text),
  magenta: (text: string) => wrap("35", text),
  cyan: (text: string) => wrap("36", text),
  white: (text: string) => wrap("37", text),
  bgRed: (text: string) => wrap("41;97;1", text),
  bgYellow: (text: string) => wrap("43;30;1", text),
  bgGreen: (text: string) => wrap("42;30;1", text),
  bgMagenta: (text: string) => wrap("45;97;1", text),
};

export function severityColor(severity: string, text: string): string {
  switch (severity) {
    case "critical":
      return color.red(color.bold(text));
    case "high":
      return color.magenta(color.bold(text));
    case "medium":
      return color.yellow(text);
    default:
      return color.cyan(text);
  }
}

export function riskBadge(risk: string): string {
  const label = ` ${risk} `;
  switch (risk) {
    case "CRITICAL":
      return color.bgRed(label);
    case "HIGH":
      return color.bgMagenta(label);
    case "MODERATE":
      return color.bgYellow(label);
    default:
      return color.bgGreen(label);
  }
}
