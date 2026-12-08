import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  Boxes,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Grid,
  LayoutDashboard,
  Menu,
  PackageCheck,
  RotateCcw,
  Search,
  UserCheck,
  X,
} from 'lucide-react';
import { useInventory } from '../../context/InventoryContext';
import { PageId } from '../../types/inventory';
import { ConfirmDialog } from '../ui/ConfirmDialog';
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

const AYKSA_PRODUCTS = [
  { name: 'Ayksa Inventory', desc: 'Stock & Multi-Warehouse', current: true },
  { name: 'Ayksa Books', desc: 'GST Billing & Accounting', current: false },
  { name: 'Ayksa CRM', desc: 'Leads & Sales Pipeline', current: false },
  { name: 'Ayksa Commerce', desc: 'Marketplace Order Hub', current: false },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    activePage,
    alerts,
    currentUser,
    users,
    globalSearch,
    toasts,
    setGlobalSearch,
    navigateTo,
    switchUser,
    resetDemoData,
    dismissToast,
    pushToast,
  } = useInventory();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const headerDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (
        headerDropdownRef.current &&
        !headerDropdownRef.current.contains(e.target as Node)
      ) {
        setNotifOpen(false);
        setSwitcherOpen(false);
        setProfileOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const handleGlobalSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (activePage !== 'inventory' && activePage !== 'movement-reports') {
      navigateTo('inventory', { inventoryTab: 'products', searchQuery: globalSearch });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F3F8FA] text-[#173E48]">
      {/* Full-Width Dark Teal Header matching Ayksa Admin & Brand Palette */}
      <header className="h-16 bg-[#064B55] text-white border-b border-[#04373E] flex items-center justify-between sticky top-0 z-30">
        {/* Left Brand Zone matching sidebar width on desktop */}
        <div
          className={`h-full flex items-center justify-between px-4 border-r border-white/10 shrink-0 transition-all duration-200 ${
            sidebarCollapsed ? 'lg:w-[76px]' : 'lg:w-[248px]'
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

          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            className="hidden lg:flex p-1.5 rounded-md text-white/75 hover:text-white hover:bg-white/10 transition-colors"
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

        {/* Right Header Area: Page Title + Search + Notifications + Product Switcher + User Profile */}
        <div className="flex-1 px-4 lg:px-7 flex items-center justify-between gap-4 min-w-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <h1 className="text-base sm:text-lg font-semibold text-white truncate font-display">
              {PAGE_TITLES[activePage]}
            </h1>
          </div>

          <div ref={headerDropdownRef} className="flex items-center gap-2 sm:gap-3 shrink-0">
            <form onSubmit={handleGlobalSearchSubmit} className="hidden md:block relative">
              <Search className="h-4 w-4 text-white/65 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Search SKU, product, ref..."
                className="w-52 lg:w-64 pl-9 pr-3 py-1.5 text-sm bg-white/10 border border-white/20 rounded-lg text-white placeholder:text-white/65 focus:outline-none focus:border-[#83D4CE] focus:bg-[#0E6670] transition-colors"
              />
            </form>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setSwitcherOpen(false);
                  setProfileOpen(false);
                }}
                className="relative p-2 rounded-lg text-white/85 hover:text-white hover:bg-white/10 border border-transparent hover:border-white/15 transition-colors"
                aria-label="Inventory notifications"
              >
                <Bell className="h-5 w-5" />
                {alerts.length > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 h-4 min-w-4 px-1 rounded-full bg-[#83D4CE] text-[#064B55] text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {alerts.length}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white text-[#173E48] border border-[#DCE6E9] rounded-xl shadow-lg z-40 overflow-hidden">
                  <div className="px-4 py-3 border-b border-[#DCE6E9] flex items-center justify-between">
                    <span className="text-sm font-semibold text-[#173E48]">
                      Inventory Alerts
                    </span>
                    <span className="text-xs text-[#71858A] tabular-nums">
                      {alerts.length} active
                    </span>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-[#DCE6E9]">
                    {alerts.length === 0 ? (
                      <div className="p-4 text-center text-xs text-[#71858A]">
                        All stock levels and operations are clear.
                      </div>
                    ) : (
                      alerts.map((alert) => (
                        <button
                          key={alert.id}
                          type="button"
                          onClick={() => {
                            navigateTo(alert.targetPage, {
                              inventoryTab:
                                alert.targetPage === 'inventory'
                                  ? (alert.targetSubTab as 'products' | 'warehouses' | 'marketplace')
                                  : undefined,
                              operationsTab:
                                alert.targetPage === 'stock-operations'
                                  ? (alert.targetSubTab as 'transfers' | 'adjustments' | 'dispatches')
                                  : undefined,
                              reportsTab:
                                alert.targetPage === 'movement-reports'
                                  ? (alert.targetSubTab as 'movements' | 'reconciliation' | 'reports')
                                  : undefined,
                            });
                            setNotifOpen(false);
                          }}
                          className="w-full text-left px-4 py-3 hover:bg-[#F3F8FA] transition-colors"
                        >
                          <p
                            className={`text-xs font-semibold ${
                              alert.severity === 'danger'
                                ? 'text-red-700'
                                : alert.severity === 'warning'
                                  ? 'text-amber-700'
                                  : 'text-[#0E6670]'
                            }`}
                          >
                            {alert.title}
                          </p>
                          <p className="text-xs text-[#71858A] mt-0.5 leading-snug">
                            {alert.description}
                          </p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Ayksa Product Switcher */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setSwitcherOpen((v) => !v);
                  setNotifOpen(false);
                  setProfileOpen(false);
                }}
                className="p-2 rounded-lg text-white/85 hover:text-white hover:bg-white/10 border border-transparent hover:border-white/15 transition-colors"
                aria-label="Ayksa product switcher"
                title="Ayksa Ecosystem"
              >
                <Grid className="h-5 w-5" />
              </button>

              {switcherOpen && (
                <div className="absolute right-0 mt-2 w-64 bg-white text-[#173E48] border border-[#DCE6E9] rounded-xl shadow-lg z-40 overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-[#DCE6E9]">
                    <p className="text-xs font-semibold text-[#71858A]">
                      Ayksa Software Suite
                    </p>
                  </div>
                  <div className="p-1.5 space-y-0.5">
                    {AYKSA_PRODUCTS.map((app) => (
                      <button
                        key={app.name}
                        type="button"
                        onClick={() => {
                          setSwitcherOpen(false);
                          if (!app.current) {
                            pushToast({
                              type: 'info',
                              title: `${app.name}`,
                              message:
                                'Part of the Ayksa business software suite (not active in this Inventory MVP).',
                            });
                          }
                        }}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-left transition-colors ${
                          app.current
                            ? 'bg-[#F3F8FA] text-[#064B55]'
                            : 'hover:bg-[#F3F8FA] text-[#173E48]'
                        }`}
                      >
                        <div>
                          <p className="text-sm font-medium">{app.name}</p>
                          <p className="text-xs text-[#71858A]">{app.desc}</p>
                        </div>
                        {app.current && <Check className="h-4 w-4 text-[#0E6670]" />}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* User Profile & Role Switcher */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((v) => !v);
                  setNotifOpen(false);
                  setSwitcherOpen(false);
                }}
                className="flex items-center gap-2 pl-2 pr-2.5 py-1.5 rounded-lg bg-[#0E6670] border border-white/15 text-white hover:bg-[#13747f] transition-colors"
              >
                <span className="h-6 w-6 rounded bg-[#83D4CE] text-[#064B55] text-[11px] font-bold flex items-center justify-center">
                  {currentUser.initials}
                </span>
                <span className="hidden sm:block text-left leading-tight">
                  <span className="block text-xs font-semibold text-white whitespace-nowrap">
                    {currentUser.name}
                  </span>
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-white/80" />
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
                      Switch Active Operator (for Approval Testing)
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
                        <div className="flex items-center gap-2.5">
                          <UserCheck className="h-3.5 w-3.5 text-[#0E6670]" />
                          <div>
                            <p>{u.name}</p>
                            <p className="text-[11px] text-[#71858A] font-normal">{u.role}</p>
                          </div>
                        </div>
                        {u.id === currentUser.id && (
                          <Check className="h-3.5 w-3.5 text-[#0E6670]" />
                        )}
                      </button>
                    ))}
                  </div>
                  <div className="border-t border-[#DCE6E9] p-2">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        setConfirmResetOpen(true);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-red-700 hover:bg-red-50 transition-colors"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Reset Demo Data</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Body Below Header: White Sidebar + Content Area */}
      <div className="flex-1 flex min-w-0 relative">
        {/* Mobile Backdrop */}
        {mobileMenuOpen && (
          <div
            className="fixed inset-0 z-30 bg-[#064B55]/40 lg:hidden"
            onClick={() => setMobileMenuOpen(false)}
          />
        )}

        {/* White Persistent Sidebar matching Ayksa Admin Portal */}
        <aside
          className={`fixed top-0 bottom-0 left-0 z-40 bg-white border-r border-[#DCE6E9] flex flex-col shrink-0 transition-all duration-200 lg:static ${
            sidebarCollapsed ? 'lg:w-[76px]' : 'lg:w-[248px]'
          } w-[248px] ${
            mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
          }`}
        >
          {/* Mobile Drawer Top Strip */}
          <div className="h-16 px-4 flex items-center justify-between bg-[#064B55] text-white lg:hidden">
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

          {/* Navigation Links */}
          <div className="flex-1 px-3 py-5 overflow-y-auto">
            {!sidebarCollapsed && (
              <p className="px-3 mb-2 text-[11px] font-semibold tracking-wider text-[#71858A]">
                Workspace
              </p>
            )}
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

          {/* Sidebar Footer */}
          <div className="px-4 py-4 border-t border-[#DCE6E9] text-xs text-[#71858A] space-y-2">
            {!sidebarCollapsed && (
              <p className="leading-relaxed">
                Illustrative local workspace. Stock changes persist in your browser.
              </p>
            )}
            <button
              type="button"
              onClick={() => setConfirmResetOpen(true)}
              title="Reset Demo Data"
              className={`inline-flex items-center gap-1.5 text-xs font-semibold text-[#0E6670] hover:text-[#064B55] transition-colors ${
                sidebarCollapsed ? 'lg:w-full lg:justify-center' : ''
              }`}
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" />
              {!sidebarCollapsed && <span>Reset Demo Data</span>}
            </button>
          </div>
        </aside>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-7 max-w-[1440px] w-full mx-auto min-w-0">
          {children}
        </main>
      </div>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

      <ConfirmDialog
        open={confirmResetOpen}
        title="Reset Demo Inventory?"
        description="This will restore the preloaded Tunez E01, E02, and E03 products, Main and Chennai warehouses, and initial sample transactions. Any custom changes will be cleared."
        confirmLabel="Reset Demo Data"
        variant="danger"
        onConfirm={() => {
          resetDemoData();
          setConfirmResetOpen(false);
        }}
        onCancel={() => setConfirmResetOpen(false)}
      />
    </div>
  );
}
