"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import Logo from "./Logo";

export default function Navbar() {
  const { user, loading, logout } = useAuth();
  const path = usePathname();
  const router = useRouter();
  const link = (href, label) => (
    <Link href={href} className={path === href || (href !== "/" && path.startsWith(href)) ? "nav-link active" : "nav-link"}>
      {label}
    </Link>
  );
  return (
    <header className="navbar no-print">
      <div className="container navbar-in">
        <Link href="/" className="brand" aria-label="FindMate home">
          <Logo />
          <span>FindMate</span>
        </Link>
        <nav className="nav">
          {link("/catalog", "Lost & Found")}
          {user && !user.is_osas && link("/my-claims", "My claims")}
          {user && link("/evaluation", "Evaluate system")}
          {user && user.is_osas && link("/staff", "Staff console")}
        </nav>
        <div className="nav-user">
          {loading ? null : user ? (
            <>
              <span className="nav-name" title={user.email}>
                {user.full_name}
              </span>
              <button
                className="btn btn-ghost btn-sm"
                onClick={async () => {
                  await logout();
                  router.push("/");
                }}
              >
                Log out
              </button>
            </>
          ) : (
            <>
              <Link href="/login" className="btn btn-ghost btn-sm">
                Log in
              </Link>
              <Link href="/register" className="btn btn-primary btn-sm">
                Create account
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
