"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { TIME_ZONE_COOKIE } from "@/lib/date-utils";

/**
 * Tells the server which time zone the browser is in, and re-renders the page
 * when that differs from what the server used (first visit, or after travelling).
 */
export function TimeZoneCookie({ serverTimeZone }: { serverTimeZone: string }) {
	const router = useRouter();

	useEffect(() => {
		const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
		if (!timeZone || timeZone === serverTimeZone) return;

		document.cookie = `${TIME_ZONE_COOKIE}=${encodeURIComponent(timeZone)}; path=/; max-age=31536000; samesite=lax`;
		router.refresh();
	}, [serverTimeZone, router]);

	return null;
}
