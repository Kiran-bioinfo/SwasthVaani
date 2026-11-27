import Link from "next/link";
import { logoutAction } from "@/app/actions";
import type { Staff } from "@/lib/auth";

const ROLE_LABEL: Record<string, string> = {
  platform_admin: "Platform admin",
  phc_admin: "PHC admin",
  doctor: "Doctor",
};

export default function Shell({
  staff,
  nav = [],
  children,
}: {
  staff: Staff;
  nav?: { href: string; label: string }[];
  children: React.ReactNode;
}) {
  return (
    <>
      <header className="topbar">
        <Link href="/" className="brand">
          <span className="brand-mark">ಸ</span>
          <span className="brand-name">SwasthVaani</span>
        </Link>

        <nav className="row" style={{ gap: 4, marginLeft: 18 }}>
          {nav.map((item) => (
            <Link key={item.href} href={item.href} className="btn btn-ghost btn-sm">
              {item.label}
            </Link>
          ))}
        </nav>

        <span className="spacer" />

        <div className="who">
          <div className="small strong">{staff.full_name}</div>
          <div className="tiny muted">
            {ROLE_LABEL[staff.role]} · <span className="mono">{staff.code}</span>
          </div>
        </div>

        <form action={logoutAction}>
          <button className="btn btn-sm">Sign out</button>
        </form>
      </header>
      {children}
    </>
  );
}
