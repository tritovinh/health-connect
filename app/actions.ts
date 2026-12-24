"use server";

import { db } from "@/lib/db";
import { auth } from "@/auth";
import { getAuthenticatedUser } from "@/lib/auth-utils";
import {
	MAX_ROLLUP_DAYS,
	fetchGoogleDailyTotals,
	type DailyTotals,
} from "@/lib/google-health";
import {
	addDays,
	getToday,
	resolveTimeZone,
	toDateString,
} from "@/lib/date-utils";
import { revalidatePath } from "next/cache";

export async function syncHealthDataAction(timeZone: string) {
	const user = await getAuthenticatedUser();
	const session = await auth();

	if (session?.error === "RefreshAccessTokenError" || !session?.accessToken) {
		return {
			success: false,
			requiresReauth: true,
			error: "Your Google session has expired. Please sign out and sign back in to reconnect.",
		};
	}

	const today = getToday(resolveTimeZone(timeZone));
	const firstDay = addDays(today, 1 - MAX_ROLLUP_DAYS);

	const { totals, failed } = await fetchGoogleDailyTotals(
		session.accessToken,
		firstDay,
		addDays(today, 1),
	);

	if (totals.size === 0 && failed.length > 0) {
		return {
			success: false,
			error: "Couldn't reach Google Health. Your saved numbers were not changed. Please try again.",
		};
	}

	// Always keep a row for today, or the dashboard would show yesterday as "today".
	const todayKey = toDateString(today);
	if (!totals.has(todayKey)) totals.set(todayKey, {});

	try {
		const savedRows = await db.dailyActivity.findMany({
			where: { userId: user.id, date: { gte: firstDay } },
			select: { date: true, steps: true, distance: true, calories: true },
		});
		const savedByDay = new Map(
			savedRows.map((row) => [toDateString(row.date), row]),
		);

		// Only write days that differ. Today is always written so "Last synced" updates.
		const changedDays = [...totals].filter(([dateKey, dayTotals]) => {
			const saved = savedByDay.get(dateKey);
			if (!saved || dateKey === todayKey) return true;
			return (Object.keys(dayTotals) as (keyof DailyTotals)[]).some(
				(metric) => dayTotals[metric] !== saved[metric],
			);
		});

		// All or nothing. A first sync can write 90 days, which takes longer than
		// Prisma's 5 second default.
		await db.$transaction(
			async (tx) => {
				// Days that haven't started yet for this user (e.g. created by a UTC-based sync)
				await tx.dailyActivity.deleteMany({
					where: { userId: user.id, date: { gt: today } },
				});

				const syncedAt = new Date();
				for (const [dateKey, dayTotals] of changedDays) {
					const date = new Date(dateKey);
					// Anything Google didn't answer is missing from dayTotals, so Prisma
					// leaves the saved value alone (or uses the default 0 on a new row).
					const values = { ...dayTotals, syncedAt };

					await tx.dailyActivity.upsert({
						where: { userId_date: { userId: user.id, date } },
						update: values,
						create: { userId: user.id, date, ...values },
					});
				}
			},
			{ timeout: 30_000 },
		);
	} catch (error) {
		console.error("Failed to save health data:", error);
		return {
			success: false,
			error: "Couldn't save your health data. Your saved numbers were not changed. Please try again.",
		};
	}

	revalidatePath("/dashboard");

	if (failed.length > 0) {
		return {
			success: false,
			error: `Couldn't update your ${failed.join(" and ")}. The saved numbers were kept. Please try again.`,
		};
	}

	return { success: true };
}
