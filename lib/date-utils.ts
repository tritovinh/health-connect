// Two different kinds of time are used in this app:
//
// 1. Calendar days (DailyActivity.date): "Dec 21" as the user lived it. Stored as
//    midnight UTC purely as a label, so Dec 21 is the same row key for everyone.
//    Never shift these into a time zone; always read them with the UTC getters.
// 2. Instants (syncedAt, createdAt): real moments. Convert these to the user's
//    time zone when displaying them.
//
// The user's time zone is only needed to work out which calendar day is "today".

export const TIME_ZONE_COOKIE = "tz";

export function resolveTimeZone(timeZone: unknown): string {
	if (typeof timeZone !== "string" || !timeZone) return "UTC";
	try {
		new Intl.DateTimeFormat("en-US", { timeZone });
		return timeZone;
	} catch {
		return "UTC";
	}
}

/** The calendar day it currently is in `timeZone`, as a midnight-UTC label. */
export function getToday(timeZone: string, now: Date = new Date()): Date {
	const parts = new Intl.DateTimeFormat("en-US", {
		timeZone,
		calendar: "gregory",
		numberingSystem: "latn",
		year: "numeric",
		month: "numeric",
		day: "numeric",
	}).formatToParts(now);
	const get = (type: string) =>
		Number(parts.find((p) => p.type === type)?.value);
	return new Date(Date.UTC(get("year"), get("month") - 1, get("day")));
}

export function addDays(day: Date, amount: number): Date {
	const result = new Date(day);
	result.setUTCDate(result.getUTCDate() + amount);
	return result;
}

/** Calendar day as "YYYY-MM-DD". */
export function toDateString(day: Date): string {
	return day.toISOString().slice(0, 10);
}

export function getStartOfWeek(today: Date): Date {
	const day = today.getUTCDay();
	return addDays(today, day === 0 ? -6 : 1 - day);
}

export function getStartOfMonth(today: Date): Date {
	return addDays(today, 1 - today.getUTCDate());
}

/** Formats a calendar day. For instants like syncedAt, use formatTime. */
export function formatDate(date: Date | string): string {
	const d = typeof date === "string" ? new Date(date) : date;
	return d.toLocaleDateString("en-US", {
		timeZone: "UTC",
		weekday: "short",
		month: "short",
		day: "numeric",
	});
}

export function formatTime(instant: Date, timeZone: string): string {
	return instant.toLocaleTimeString("en-US", { timeZone });
}
