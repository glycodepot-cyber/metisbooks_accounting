import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { clearSession } from "../lib/config";
import { BoxIcon } from "lucide-react";

interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
  badge?: string;
  badgeTone?: "primary" | "secondary" | "amber";
}

function HomeIcon() {
  return (
    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75}
        d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
    </svg>
  );
}

function UserIcon() {
  return (
    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75}
        d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
    </svg>
  );
}

function BellIcon() {
  return (
    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75}
        d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
    </svg>
  );
}

function CogIcon() {
  return (
    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75}
        d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
    </svg>
  );
}

function InvoiceIcon() {
  return (
    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75}
        d="M9 14l6-6m-5.5.5h.01m4.99 5h.01M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16l3.5-2 3.5 2 3.5-2 3.5 2z" />
    </svg>
  );
}

function SparklesIcon() {
  return (
    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75}
        d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.286L13 21l-2.286-6.857L5 12l5.714-2.286L13 3z" />
    </svg>
  );
}

function ClipboardListIcon() {
  return (
    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75}
        d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
    </svg>
  );
}

function ShoppingCartIcon() {
  return (
    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75}
        d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
    </svg>
  );
}

function LogoutIcon() {
  return (
    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
    </svg>
  );
}

// function PhoneCallIcon() {
//   return (
//     <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
//       <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75}
//         d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
//     </svg>
//   );
// }

function FinanceIcon() {
  return (
    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75}
        d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  );
}

const navItems: NavItem[] = [
  { to: "/", label: "Dashboard", icon: <HomeIcon /> },
  { to: "/finance", label: "Financial Dashboard", icon: <FinanceIcon />, badge: "ERP", badgeTone: "primary" },
  // { to: "/votel", label: "CRM Hub", icon: <PhoneCallIcon />, badge: "VOTEL", badgeTone: "secondary" },
  // { to: "/crm", label: "CRM Deals & Stages", icon: <ClipboardListIcon />, badge: "CRM", badgeTone: "primary" },
  { to: "/copilot", label: "AI Copilot", icon: <SparklesIcon />, badge: "AI", badgeTone: "secondary" },
  { to: "/contacts", label: "Contacts", icon: <UserIcon /> },
  { to: "/invoices", label: "Invoices", icon: <InvoiceIcon /> },
  { to: "/quotations", label: "Quotations", icon: <ClipboardListIcon /> },
  { to: "/purchase-orders", label: "Purchase Orders", icon: <ShoppingCartIcon /> },
  { to: "/products", label: "Products", icon: <BoxIcon /> },
  { to: "/events", label: "Events", icon: <BellIcon /> },
  { to: "/profile", label: "Profile", icon: <UserIcon /> },
  { to: "/settings", label: "Settings", icon: <CogIcon /> },
];

const badgeStyles: Record<NonNullable<NavItem["badgeTone"]>, string> = {
  primary: "bg-primary/10 text-primary border border-primary/15",
  secondary: "bg-secondary/10 text-secondary border border-secondary/20",
  amber: "bg-amber-50 text-amber-700 border border-amber-200",
};

export function Layout() {
  const navigate = useNavigate();

  return (
    <div className="flex h-screen bg-slate-50 overflow-hidden print:h-auto print:overflow-visible print:bg-white print:block">
      {/* ================= Sidebar ================= */}
      <aside
        id="app-sidebar"
        data-no-print="true"
        className="w-64 bg-white border-r border-slate-200/80 flex flex-col shrink-0 print:hidden no-print"
      >
        {/* Logo / Brand */}
        <div className="flex items-center px-4 h-16 border-b border-slate-200/80">
          <img
            src="/logo.png"
            alt="MetisSuite AI"
            className="h-9 w-auto m-auto max-w-[200px] object-contain rounded-lg"
          />
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-3 py-4 overflow-y-auto">
          <p className="px-3 mb-2 text-[10px] font-semibold text-slate-400 uppercase tracking-[0.14em]">
            Workspace
          </p>

          <div className="space-y-0.5">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === "/"}
                className={({ isActive }) =>
                  `group relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 ${isActive
                    ? "bg-primary text-white shadow-sm shadow-primary/20"
                    : "text-slate-600 hover:bg-slate-100/70 hover:text-primary"
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {/* Active accent bar (left) */}
                    <span
                      className={`absolute left-0 top-1/2 -translate-y-1/2 h-6 w-0.5 rounded-r-full transition-all ${isActive ? "bg-secondary opacity-100" : "opacity-0"
                        }`}
                    />
                    <span
                      className={
                        isActive
                          ? "text-secondary"
                          : "text-slate-400 group-hover:text-secondary transition-colors"
                      }
                    >
                      {item.icon}
                    </span>
                    <span className="flex-1">{item.label}</span>
                    {item.badge && (
                      <span
                        className={`text-[9px] font-bold px-1.5 py-0.5 rounded-md tracking-wider ${isActive
                          ? "bg-white/10 text-white border border-white/20"
                          : badgeStyles[item.badgeTone ?? "primary"]
                          }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            ))}
          </div>
        </nav>     

        {/* Footer / Sign out */}
        <div className="px-3 py-3 border-t border-slate-200/80">
          <button
            onClick={() => {
              clearSession();
              navigate("/login");
            }}
            className="group w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-600 hover:bg-rose-50 hover:text-rose-700 transition-colors"
            title="Sign Out"
          >
            <span className="text-slate-400 group-hover:text-rose-600 transition-colors">
              <LogoutIcon />
            </span>
            <span className="flex-1 text-left">Sign out</span>
            <svg
              className="w-3.5 h-3.5 text-slate-300 group-hover:text-rose-400 transition-colors"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </button>
          <div className="mt-2 px-3 flex items-center justify-between">
            <p className="text-[10px] text-slate-400 font-mono">v1.0.0</p>
            <p className="text-[10px] text-slate-400">MetisSuite</p>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-y-auto print:overflow-visible print:h-auto print:w-full print:p-0 print:m-0">
        <Outlet />
      </main>
    </div>
  );
}