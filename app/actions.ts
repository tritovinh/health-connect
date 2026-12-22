"use server";

import { db } from "@/lib/db";
import { auth } from "@/auth";
import { getAuthenticatedUser } from "@/lib/auth-utils";
import { fetchGoogleDayData } from "@/lib/google-health";
import {
	addDays,
	getToday,
	resolveTimeZone,
	toDateString,
} from "@/lib/date-utils";
import { revalidatePath } from "next/cache";

async function syncHealthEachDay(
	calendarDate: Date,
	userId: string,
	sessionToken: string,
) {
	const dateStr = toDateString(calendarDate);
	try {
		const healthData = await fetchGoogleDayData(
			sessionToken,
			dateStr,
			dateStr,
		);

		const saved = await db.dailyActivity.upsert({
			where: {
				userId_date: {
					userId: userId,
					date: calendarDate,
				},
			},
			update: {
				steps: healthData.steps,
				distance: healthData.distance,
				calories: healthData.calories,
				sleepMin: healthData.sleepMin,
				syncedAt: new Date(),
			},
			create: {
				userId: userId,
				date: calendarDate,
				steps: healthData.steps,
				distance: healthData.distance,
				calories: healthData.calories,
				sleepMin: healthData.sleepMin,
			},
		});

		revalidatePath("/dashboard");

		return {
			success: true,
			date: dateStr,
			steps: saved.steps,
			distance: saved.distance,
			calories: saved.calories,
		};
	} catch (error: any) {
		console.error("Failed to sync health data:", error);
		return {
			success: false,
			error: error?.message || "Failed to sync health data.",
		};
	}
}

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

	// Days that haven't started yet for this user (e.g. created by a UTC-based sync)
	await db.dailyActivity.deleteMany({
		where: { userId: user.id, date: { gt: today } },
	});

	for (let i = 29; i >= 0; i--) {
		await syncHealthEachDay(addDays(today, -i), user.id, session.accessToken);
	}
}
