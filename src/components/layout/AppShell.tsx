import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Boxes,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  Menu,
  PackageCheck,
  X,
} from 'lucide-react';
import { useInventory } from '../../context/InventoryContext';
import { PageId } from '../../types/inventory';
import { ToastContainer } from '../ui/ToastContainer';

interface NavItem {
  id: PageId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'inventory', label: 'Inventory', icon: Boxes },
  { id: 'stock-inward', label: 'Stock Inward', icon: PackageCheck },
  { id: 'stock-operations', label: 'Stock Operations', icon: ArrowLeftRight },
  { id: 'movement-reports', label: 'Movement & Reports', icon: BarChart3 },
];

const PAGE_TITLES: Record<PageId, string> = {
  dashboard: 'Inventory Dashboard',
  inventory: 'Inventory Management',
  'stock-inward': 'Stock Inward / GRN',
  'stock-operations': 'Stock Operations',
  'movement-reports': 'Movement & Reports',
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    activePage,
    inventoryTab,
    operationsTab,
    reportsTab,
    currentUser,
    users,
    toasts,
    navigateTo,
    switchUser,
    dismissToast,
  } = useInventory();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const headerDropdownRef = useRef<HTMLDivElement>(null);
  const mainScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (
        headerDropdownRef.current &&
        !headerDropdownRef.current.contains(e.target as Node)
      ) {
        setProfileOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Reset main viewport scroll cleanly when switching primary screens or sub-tabs
  useEffect(() => {
    mainScrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
  }, [activePage, inventoryTab, operationsTab, reportsTab]);

  return (
    <div className="h-dvh w-full flex flex-col overflow-hidden bg-[#F3F8FA] text-[#173E48]">
      {/* Fixed Tier-1 Dark Teal Header: Brand + Screen Title + Clean Profile Switcher */}
      <header className="h-16 shrink-0 bg-[#064B55] text-white border-b border-[#04373E] flex items-center justify-between z-30">
        {/* Left Brand Zone */}
        <div
          className={`h-full flex items-center justify-between px-4 border-r border-white/10 shrink-0 transition-all duration-200 ${
            sidebarCollapsed ? 'lg:w-[76px] lg:justify-center lg:px-2' : 'lg:w-[248px]'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 rounded-lg text-white/90 hover:bg-white/10"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={() => navigateTo('dashboard')}
              className="flex items-center gap-2.5 text-left focus:outline-none min-w-0"
            >
              <div className="h-10 w-10 rounded-lg bg-white px-1 py-0.5 flex items-center justify-center shrink-0 shadow-xs">
                <img
                  src="/assets/aistudio/image_37126b64.png"
                  alt="Ayksa logo"
                  className="h-full w-full object-contain"
                />
              </div>
              {!sidebarCollapsed && (
                <div className="leading-tight hidden sm:block">
                  <span className="block text-sm font-bold tracking-wide text-white font-display">
                    AYKSA
                  </span>
                  <span className="block text-[10px] font-semibold tracking-widest text-[#83D4CE]">
                    INVENTORY
                  </span>
                </div>
              )}
            </button>
          </div>
        </div>

        {/* Right Header Area: Active Screen Title + Clean Account Menu */}
        <div className="flex-1 px-4 lg:px-7 flex items-center justify-between gap-4 min-w-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <h1 className="text-base sm:text-lg font-semibold text-white truncate font-display">
              {PAGE_TITLES[activePage]}
            </h1>
          </div>

          <div ref={headerDropdownRef} className="flex items-center shrink-0">
            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileOpen((v) => !v)}
                className="flex items-center gap-2.5 px-3 py-1.5 rounded-lg bg-[#0E6670] border border-white/15 text-white hover:bg-[#13747f] transition-colors"
              >
                <span className="text-xs font-semibold text-white whitespace-nowrap">
                  {currentUser.name}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-white/80 shrink-0" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-72 bg-white text-[#173E48] border border-[#DCE6E9] rounded-xl shadow-lg z-40 overflow-hidden">
                  <div className="px-4 py-3 border-b border-[#DCE6E9]">
                    <p className="text-sm font-semibold text-[#173E48]">{currentUser.name}</p>
                    <p className="text-xs text-[#71858A]">{currentUser.email}</p>
                    <p className="mt-1 text-xs font-medium text-[#0E6670]">
                      {currentUser.role}
                    </p>
                  </div>
                  <div className="p-2">
                    <p className="px-2 py-1 text-[11px] font-semibold text-[#71858A]">
                      Switch Active Operator
                    </p>
                    {users.map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => {
                          switchUser(u.id);
                          setProfileOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left text-xs transition-colors ${
                          u.id === currentUser.id
                            ? 'bg-[#F3F8FA] text-[#064B55] font-semibold'
                            : 'hover:bg-[#F3F8FA] text-[#173E48]'
                        }`}
                      >
                        <div>
                          <p>{u.name}</p>
                          <p className="text-[11px] text-[#71858A] font-normal">{u.role}</p>
                        </div>
                        {u.id === currentUser.id && (
                          <Check className="h-3.5 w-3.5 text-[#0E6670]" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Tier-2 Workspace Body: Anchored Left Sidebar + Dedicated Scrollable Main Viewport */}
      <div className="flex-1 flex min-h-0 min-w-0 relative overflow-hidden">
        {/* Mobile Backdrop */}
        {mobileMenuOpen && (
          <div
            className="fixed inset-0 z-30 bg-[#064B55]/40 lg:hidden"
            onClick={() => setMobileMenuOpen(false)}
          />
        )}

        {/* White Persistent Sidebar */}
        <aside
          className={`fixed inset-y-0 left-0 z-40 bg-white border-r border-[#DCE6E9] flex flex-col shrink-0 transition-all duration-200 lg:static lg:h-full ${
            sidebarCollapsed ? 'lg:w-[76px]' : 'lg:w-[248px]'
          } w-[248px] ${
            mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
          }`}
        >
          {/* Mobile Drawer Top Strip */}
          <div className="h-16 px-4 shrink-0 flex items-center justify-between bg-[#064B55] text-white lg:hidden">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-lg bg-white p-1 flex items-center justify-center">
                <img
                  src="/assets/aistudio/image_37126b64.png"
                  alt="Ayksa logo"
                  className="h-full w-full object-contain"
                />
              </div>
              <span className="text-sm font-bold tracking-wide font-display">
                AYKSA INVENTORY
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="p-1.5 rounded-md text-white/80 hover:text-white hover:bg-white/10"
              aria-label="Close navigation menu"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Navigation Links (Independently Scrollable if Viewport is Short) */}
          <div className="flex-1 min-h-0 px-3 py-4 overflow-y-auto overscroll-contain ayksa-scroll">
            <div
              className={`flex items-center mb-2 ${
                sidebarCollapsed ? 'lg:justify-center' : 'justify-between px-3'
              }`}
            >
              {!sidebarCollapsed && (
                <p className="text-[11px] font-semibold tracking-wider text-[#71858A]">
                  Workspace
                </p>
              )}
              <button
                type="button"
                onClick={() => setSidebarCollapsed((c) => !c)}
                className="hidden lg:flex p-1 rounded-md text-[#71858A] hover:text-[#064B55] hover:bg-[#F3F8FA] transition-colors"
                aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              >
                {sidebarCollapsed ? (
                  <ChevronRight className="h-4 w-4" />
                ) : (
                  <ChevronLeft className="h-4 w-4" />
                )}
              </button>
            </div>

            <nav className="space-y-1" aria-label="Main navigation">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      navigateTo(item.id);
                      setMobileMenuOpen(false);
                    }}
                    title={sidebarCollapsed ? item.label : undefined}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors whitespace-nowrap ${
                      sidebarCollapsed ? 'lg:justify-center lg:px-2' : ''
                    } ${
                      isActive
                        ? 'bg-[#E9F4F5] text-[#064B55] font-semibold border border-[#C6E2E5]'
                        : 'text-[#4B646B] font-medium hover:bg-[#F3F8FA] hover:text-[#064B55] border border-transparent'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        isActive ? 'text-[#064B55]' : 'text-[#71858A]'
                      }`}
                    />
                    {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                  </button>
                );
              })}
            </nav>
          </div>
        </aside>

        {/* Tier-3 Scrollable Main Content Viewport (keyed per page for clean individual page scroll) */}
        <div
          key={activePage}
          ref={mainScrollRef}
          className="flex-1 min-w-0 h-full overflow-y-auto overflow-x-hidden overscroll-contain ayksa-scroll"
        >
          <main className="p-4 sm:p-6 lg:p-7 max-w-[1440px] w-full mx-auto min-w-0">
            {children}
          </main>
        </div>
      </div>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
