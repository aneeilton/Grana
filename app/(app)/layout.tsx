import { BottomNav } from "@/components/BottomNav";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-1 flex-col">
      {/* brilho colorido atrás do vidro (ver .glass-glow em globals.css) */}
      <div aria-hidden className="glass-glow mx-auto max-w-md">
        <span />
        <span />
        <span />
        <span />
      </div>
      <main className="relative flex-1 pb-28">{children}</main>
      <BottomNav />
    </div>
  );
}
