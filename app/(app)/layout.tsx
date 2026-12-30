import { Sidebar } from "@/app/components/Sidebar";

export default function AppLayout({ children }: { children: React.ReactNode }) {
	return (
		<div className="flex flex-1 flex-col lg:flex-row">
			<Sidebar />
			<div className="min-w-0 flex-1 pb-20 lg:pb-0">{children}</div>
		</div>
	);
}
