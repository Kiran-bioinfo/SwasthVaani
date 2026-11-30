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
  active,
  children,
}: {
  staff: Staff;
  nav?: { href: string; label: string }[];
  active?: string;
  children: React.ReactNode;
}) {
  return (
    <>
      <header className="topbar">
        <Link href="/" className="brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/mark.svg" alt="" className="brand-mark" width={30} height={30} aria-hidden="true" />
          <span className="brand-name">SwasthVaani</span>
        </Link>

        <nav className="row" style={{ gap: 4, marginLeft: 18 }} aria-label="Sections">
          {nav.map((item) => {
            const isActive = item.href === active;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`btn btn-ghost btn-sm${isActive ? " is-active" : ""}`}
                aria-current={isActive ? "page" : undefined}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <span className="spacer" />

        <div className="who">
          <div className="small strong who-name">{staff.full_name}</div>
          <div className="tiny muted who-role">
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
