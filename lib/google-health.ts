import { toDateString } from "@/lib/date-utils";

const GOOGLE_HEALTH_API = "https://health.googleapis.com/v4/users/me";

/** Google allows at most 90 days per dailyRollUp request for the types below. */
export const MAX_ROLLUP_DAYS = 90;

/** One day's total for one data type, as returned by Google's dailyRollUp. */
interface RollupPoint {
	civilStartTime?: {
		date?: { year?: number; month?: number; day?: number };
	};
	steps?: { countSum?: string };
	distance?: { millimetersSum?: string };
	activeEnergyBurned?: { kcalSum?: number };
}

/** A field is missing when Google gave no answer for it, which is not the same as 0. */
export interface DailyTotals {
	steps?: number;
	distance?: number;
	calories?: number;
}

// Google leaves the value out of a day when nothing was recorded, so missing means 0.
const METRICS: Record<
	keyof DailyTotals,
	{ dataType: string; read: (point: RollupPoint) => number }
> = {
	steps: {
		dataType: "steps",
		read: (point) => Number(point.steps?.countSum ?? 0),
	},
	distance: {
		dataType: "distance",
		read: (point) => {
			const km = Number(point.distance?.millimetersSum ?? 0) / 1_000_000;
			return Number(km.toFixed(2));
		},
	},
	calories: {
		dataType: "active-energy-burned",
		read: (point) => Math.round(Number(point.activeEnergyBurned?.kcalSum ?? 0)),
	},
};

function toCivilDateTime(day: Date) {
	return {
		date: {
			year: day.getUTCFullYear(),
			month: day.getUTCMonth() + 1,
			day: day.getUTCDate(),
		},
	};
}

/**
 * Asks Google for finished daily totals of one data type. Google merges overlapping
 * records and splits days by the user's own local time.
 */
async function fetchDailyRollup(
	dataType: string,
	accessToken: string,
	startDay: Date,
	endDay: Date,
): Promise<RollupPoint[]> {
	const points: RollupPoint[] = [];
	let pageToken: string | undefined;

	do {
		const response = await fetch(
			`${GOOGLE_HEALTH_API}/dataTypes/${dataType}/dataPoints:dailyRollUp`,
			{
				method: "POST",
				signal: AbortSignal.timeout(15_000),
				headers: {
					Authorization: `Bearer ${accessToken}`,
					Accept: "application/json",
					"Content-Type": "application/json",
				},
				body: JSON.stringify({
					range: {
						start: toCivilDateTime(startDay),
						end: toCivilDateTime(endDay),
					},
					windowSizeDays: 1,
					pageToken,
				}),
			},
		);
		if (!response.ok) {
			throw new Error(`Google ${response.status}: ${await response.text()}`);
		}

		const data = await response.json();
		points.push(...(data.rollupDataPoints ?? []));

		const nextPageToken: string | undefined = data.nextPageToken || undefined;
		if (nextPageToken && nextPageToken === pageToken) {
			throw new Error("Google returned the same page twice");
		}
		pageToken = nextPageToken;
	} while (pageToken);

	return points;
}

/**
 * Daily totals from `startDay` up to but not including `endDay`, keyed by "YYYY-MM-DD".
 * A data type that couldn't be fetched is listed in `failed` and left out of the
 * totals, so callers can keep what they already have instead of saving a wrong 0.
 */
export async function fetchGoogleDailyTotals(
	accessToken: string,
	startDay: Date,
	endDay: Date,
): Promise<{
	totals: Map<string, DailyTotals>;
	failed: (keyof DailyTotals)[];
}> {
	const totals = new Map<string, DailyTotals>();
	const failed: (keyof DailyTotals)[] = [];

	await Promise.all(
		(Object.keys(METRICS) as (keyof DailyTotals)[]).map(async (metric) => {
			const { dataType, read } = METRICS[metric];
			try {
				const points = await fetchDailyRollup(
					dataType,
					accessToken,
					startDay,
					endDay,
				);

				// Check every day before keeping any, so a bad response changes nothing.
				const values = points.map((point) => {
					const { year, month, day } = point.civilStartTime?.date ?? {};
					const value = read(point);
					if (!year || !month || !day || !Number.isFinite(value)) {
						throw new Error(`Unexpected data: ${JSON.stringify(point)}`);
					}
					const date = toDateString(new Date(Date.UTC(year, month - 1, day)));
					return [date, value] as const;
				});

				for (const [date, value] of values) {
					totals.set(date, { ...totals.get(date), [metric]: value });
				}
			} catch (error) {
				console.error(`[${dataType}] Google Health sync failed:`, error);
				failed.push(metric);
			}
		}),
	);

	return { totals, failed };
}
