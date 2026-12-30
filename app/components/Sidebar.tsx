"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
	Activity,
	LayoutDashboard,
	Users,
	type LucideIcon,
} from "lucide-react";

const NAV_ITEMS: { href: string; label: string; icon: LucideIcon }[] = [
	{ href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
	{ href: "/friends", label: "My Circle", icon: Users },
];

export function Sidebar() {
	const pathname = usePathname();

	return (
		<aside className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--line)] bg-[var(--rail)] p-3 backdrop-blur lg:sticky lg:inset-x-auto lg:bottom-auto lg:top-0 lg:h-dvh lg:w-20 lg:shrink-0 lg:border-r lg:border-t-0 lg:px-4 lg:py-8 xl:w-[248px]">
			<div className="mx-auto mb-8 hidden h-10 w-10 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--accent)_18%,transparent)] text-[var(--accent)] lg:flex xl:ml-1">
				<Activity className="h-5 w-5" aria-hidden="true" />
			</div>

			<nav aria-label="Main">
				<ul className="flex gap-2 lg:flex-col lg:gap-1">
					{NAV_ITEMS.map(({ href, label, icon: Icon }) => {
						const isActive =
							pathname === href ||
							pathname.startsWith(`${href}/`);

						return (
							<li key={href} className="flex-1 lg:flex-none">
								<Link
									href={href}
									aria-current={isActive ? "page" : undefined}
									title={label}
									data-on={isActive ? "true" : "false"}
									className="nav-link justify-center xl:justify-start"
								>
									<Icon
										className="h-5 w-5 shrink-0"
										aria-hidden="true"
									/>
									<span className="lg:sr-only xl:not-sr-only">
										{label}
									</span>
								</Link>
							</li>
						);
					})}
				</ul>
			</nav>
		</aside>
	);
}
