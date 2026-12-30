/**
 * Utilidades puras para datas sem hora (YYYY-MM-DD), com fuso de São Paulo
 * para o cálculo de "hoje" (D-51 / V5-10).
 */

export const APP_TIME_ZONE = "America/Sao_Paulo";

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function isValidDateOnly(value: string): boolean {
  if (!DATE_ONLY_REGEX.test(value)) {
    return false;
  }

  const [yearRaw, monthRaw, dayRaw] = value.split("-");
  const year = Number.parseInt(yearRaw ?? "", 10);
  const month = Number.parseInt(monthRaw ?? "", 10);
  const day = Number.parseInt(dayRaw ?? "", 10);

  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
    return false;
  }

  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

export function formatDateOnlyInTimeZone(date: Date, timeZone = APP_TIME_ZONE): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const values = new Map(parts.map((part) => [part.type, part.value]));

  return `${values.get("year") ?? "0000"}-${values.get("month") ?? "00"}-${values.get("day") ?? "00"}`;
}

export function todayInSaoPaulo(now: Date = new Date()): string {
  return formatDateOnlyInTimeZone(now, APP_TIME_ZONE);
}

export function formatDateOnlyPtBr(value: string | null | undefined): string {
  if (!value || !isValidDateOnly(value)) {
    return "—";
  }

  const [yearRaw, monthRaw, dayRaw] = value.split("-");

  return `${dayRaw}/${monthRaw}/${yearRaw}`;
}
