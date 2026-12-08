import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { NavLink, Link, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FixFlowBrandMark, PortalShieldMark } from '@/components/layout/FixFlowLogo';
import { StatusBadge } from '@/components/shared/Badges';
import { useAuth } from '@/features/auth/AuthContext';
import { useOrgComplaints } from '@/features/complaints/api';
import { useRealtimeSync } from '@/features/realtime/useRealtimeSync';
import { ROLE_NAV_ITEMS, ROLE_PORTAL_LABELS } from '@/lib/constants';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { getInitials } from '@/utils/formatters';

interface AppShellProps {
  pageTitle: string;
  breadcrumbParent?: { label: string; to: string };
  children: ReactNode;
}

export function AppShell({ pageTitle, breadcrumbParent, children }: AppShellProps) {
  const { profile, signOut } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const navigate = useNavigate();

  useRealtimeSync(profile);

  const searchableComplaintsQuery = useOrgComplaints(profile);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target as Node)
      ) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const rows = searchableComplaintsQuery.data ?? [];
    return rows
      .filter((c) => {
        const matchesTicket = c.ticket_code.toLowerCase().includes(q);
        const matchesTitle = c.title.toLowerCase().includes(q);
        const matchesLocation = (c.location?.name ?? '').toLowerCase().includes(q);
        return matchesTicket || matchesTitle || matchesLocation;
      })
      .slice(0, 6);
  }, [searchQuery, searchableComplaintsQuery.data]);

  const { data: counts } = useQuery({
    queryKey: ['shell-counts', profile?.id, profile?.role],
    enabled: Boolean(profile && isSupabaseConfigured && supabase),
    queryFn: async () => {
      if (!profile || !supabase) return { complaints: 0, notifications: 0 };

      const [notifResult, complaintResult] = await Promise.all([
        supabase
          .from('notifications')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', profile.id)
          .eq('is_read', false),
        profile.role === 'Reporter'
          ? supabase
              .from('complaints')
              .select('id', { count: 'exact', head: true })
              .eq('reporter_id', profile.id)
              .neq('status', 'Closed')
          : profile.role === 'Technician'
            ? supabase
                .from('complaints')
                .select('id', { count: 'exact', head: true })
                .eq('assigned_technician_id', profile.id)
                .neq('status', 'Closed')
            : supabase
                .from('complaints')
                .select('id', { count: 'exact', head: true })
                .eq('organization_id', profile.organization_id)
                .neq('status', 'Closed'),
      ]);

      return {
        notifications: notifResult.count ?? 0,
        complaints: complaintResult.count ?? 0,
      };
    },
    staleTime: 30_000,
  });

  if (!profile) return null;

  const navItems = ROLE_NAV_ITEMS.filter((item) => item.roles.includes(profile.role));
  const orgName = profile.organization?.name ?? 'Organization';
  const portalLabel = ROLE_PORTAL_LABELS[profile.role];
  const unreadCount = counts?.notifications ?? 0;
  const openComplaintCount = counts?.complaints ?? 0;

  const handleSignOut = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  const handleSearchKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setSearchFocused(false);
      return;
    }
    if (e.key === 'Enter' && searchQuery.trim()) {
      e.preventDefault();
      if (searchMatches.length > 0) {
        const top = searchMatches[0];
        setSearchFocused(false);
        setSearchQuery('');
        navigate(`/complaints/${top.id}`);
        return;
      }
      const fallbackRoute =
        profile.role === 'Admin'
          ? '/admin/complaints'
          : profile.role === 'Technician'
            ? '/technician/tasks'
            : profile.role === 'Reporter'
              ? '/my-complaints'
              : null;
      if (fallbackRoute) {
        setSearchFocused(false);
        navigate(`${fallbackRoute}?q=${encodeURIComponent(searchQuery.trim())}`);
      }
    }
  };

  const renderSidebarContent = (onNavigate?: () => void) => (
    <>
      <div className="flex flex-col gap-gutter-lg p-gutter-lg">
        {/* Brand Mark */}
        <Link to="/dashboard" onClick={onNavigate} className="flex items-center gap-gutter-sm px-gutter-xs">
          <FixFlowBrandMark size={36} />
          <div className="flex flex-col">
            <span className="font-title text-title-md text-light-primary leading-none">FixFlow</span>
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Smart Maintenance
            </span>
          </div>
        </Link>

        {/* Primary Role-Based Navigation */}
        <nav aria-label={`${profile.role} navigation`} className="flex flex-col gap-gutter-xs">
          {navItems.map((item) => {
            const badgeCount =
              item.badgeKey === 'complaints'
                ? openComplaintCount
                : item.badgeKey === 'notifications'
                  ? unreadCount
                  : 0;

            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={onNavigate}
                className={({ isActive }) =>
                  `flex items-center justify-between gap-gutter-sm px-gutter-md py-gutter-sm rounded font-label text-label-lg transition-colors duration-state-change ${
                    isActive
                      ? 'bg-accent-container text-on-accent-container'
                      : 'text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span className="flex items-center gap-gutter-sm min-w-0">
                      <span
                        className={`material-symbols-outlined text-headline-md shrink-0 ${
                          isActive ? 'material-symbol-filled' : ''
                        }`}
                        aria-hidden="true"
                      >
                        {item.icon}
                      </span>
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.badgeKey === 'complaints' && badgeCount > 0 && (
                      <span
                        role="status"
                        className="inline-flex items-center justify-center min-w-6 h-6 px-gutter-xs rounded-full bg-accent text-on-accent font-label text-label-sm tabular-nums"
                      >
                        {badgeCount}
                      </span>
                    )}
                    {item.badgeKey === 'notifications' && badgeCount > 0 && (
                      <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                        {badgeCount}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>
      </div>

      {/* Role & Organization Portal Footer */}
      <div className="p-gutter-lg border-t border-light-outline-variant/50 flex flex-col gap-gutter-sm">
        <div className="rounded bg-light-surface-container-low p-gutter-md flex items-center gap-gutter-sm">
          <PortalShieldMark size={28} />
          <div className="flex flex-col min-w-0">
            <span className="font-label text-label-md text-light-primary leading-tight truncate">
              {portalLabel}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant leading-tight truncate">
              {orgName}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void handleSignOut()}
          className="flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded text-light-on-surface-variant font-label text-label-md hover:bg-light-error-container/40 hover:text-light-error transition-colors duration-state-change"
        >
          <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
            logout
          </span>
          <span>Sign Out</span>
        </button>
      </div>
    </>
  );

  return (
    <div className="min-h-screen flex bg-light-surface">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 shrink-0 min-h-screen bg-light-surface-container-lowest border-r border-light-outline-variant/60 justify-between">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-light-scrim/40"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside
            aria-label="Mobile navigation drawer"
            className="relative z-50 w-72 max-w-[85vw] bg-light-surface-container-lowest h-full flex flex-col justify-between shadow-xl overflow-y-auto"
          >
            {renderSidebarContent(() => setMobileMenuOpen(false))}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Sticky Top Navigation Bar */}
        <header className="sticky top-0 z-20 bg-light-surface-container-lowest border-b border-light-outline-variant/60 px-gutter-lg py-gutter-md">
          <div className="flex items-center justify-between gap-gutter-md">
            <div className="flex items-center gap-gutter-md min-w-0">
              <button
                type="button"
                aria-label="Toggle navigation menu"
                aria-expanded={mobileMenuOpen}
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded bg-light-surface-container-low text-light-on-surface"
              >
                <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                  menu
                </span>
              </button>
              <div className="lg:hidden">
                <FixFlowBrandMark size={32} />
              </div>

              <div className="flex items-center gap-gutter-sm min-w-0">
                {breadcrumbParent ? (
                  <div className="flex items-center gap-gutter-sm min-w-0">
                    <Link
                      to={breadcrumbParent.to}
                      className="inline-flex items-center gap-gutter-xs text-light-on-surface-variant hover:text-light-primary font-label text-label-md"
                    >
                      <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                        arrow_back
                      </span>
                      <span>{breadcrumbParent.label}</span>
                    </Link>
                    <span className="font-body text-body-sm text-light-outline">/</span>
                    <span className="font-mono text-mono-sm text-light-primary truncate">
                      {pageTitle}
                    </span>
                  </div>
                ) : (
                  <>
                    <span className="font-title text-title-md text-light-primary truncate">
                      {pageTitle}
                    </span>
                    <span className="hidden sm:inline-flex items-center px-gutter-sm py-gutter-xs rounded-full bg-light-surface-container-low text-light-on-surface-variant font-label text-label-sm">
                      {orgName}
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* Search + Utilities + User Profile */}
            <div className="flex items-center gap-gutter-md">
              <div ref={searchContainerRef} className="hidden md:block relative w-72">
                <label className="relative flex items-center w-full">
                  <span className="sr-only">Search FixFlow</span>
                  <span
                    aria-hidden="true"
                    className="material-symbols-outlined text-headline-md text-light-on-surface-variant absolute left-3 pointer-events-none"
                  >
                    search
                  </span>
                  <input
                    type="search"
                    value={searchQuery}
                    onFocus={() => setSearchFocused(true)}
                    onKeyDown={handleSearchKeyDown}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setSearchFocused(true);
                    }}
                    placeholder="Search ticket #FF or title..."
                    aria-label="Global complaint search"
                    className="w-full min-h-[40px] pl-10 pr-gutter-md py-gutter-xs rounded bg-light-surface-container-low border border-light-outline-variant/80 text-light-on-surface placeholder:text-light-outline font-body text-body-md focus:bg-light-surface-container-lowest focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none transition-colors duration-state-change"
                  />
                </label>

                {searchFocused && searchQuery.trim().length > 0 && (
                  <div
                    role="listbox"
                    aria-label="Search results"
                    className="absolute right-0 mt-gutter-xs w-96 max-w-[90vw] rounded-md bg-light-surface-container-lowest border border-light-outline-variant shadow-lg z-30 overflow-hidden"
                  >
                    {searchMatches.length === 0 ? (
                      <div className="p-gutter-md font-body text-body-sm text-light-on-surface-variant">
                        No matching complaints found for &ldquo;{searchQuery.trim()}&rdquo;.
                      </div>
                    ) : (
                      <ul className="divide-y divide-light-outline-variant/40 max-h-80 overflow-y-auto">
                        {searchMatches.map((match) => (
                          <li key={match.id}>
                            <button
                              type="button"
                              onClick={() => {
                                setSearchFocused(false);
                                setSearchQuery('');
                                navigate(`/complaints/${match.id}`);
                              }}
                              className="w-full text-left px-gutter-md py-gutter-sm hover:bg-light-surface-container-low flex items-center justify-between gap-gutter-sm transition-colors"
                            >
                              <div className="flex flex-col min-w-0">
                                <span className="font-mono text-mono-sm text-light-on-surface-variant">
                                  {match.ticket_code}
                                </span>
                                <span className="font-label text-label-md text-light-on-surface truncate">
                                  {match.title}
                                </span>
                                <span className="font-body text-body-sm text-light-on-surface-variant truncate">
                                  {match.location?.name ?? 'Location unspecified'}
                                </span>
                              </div>
                              <StatusBadge status={match.status} />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              <button
                type="button"
                aria-label="Help and guide"
                onClick={() => setHelpOpen((prev) => !prev)}
                className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-lowest text-light-on-surface-variant border border-light-outline-variant transition-colors duration-state-change hover:bg-light-surface-container-low hover:text-light-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                  help_outline
                </span>
              </button>

              {profile.role !== 'Management' && (
                <Link
                  to="/notifications"
                  aria-label={`Notifications (${unreadCount} unread)`}
                  className="relative inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-lowest text-light-on-surface-variant border border-light-outline-variant transition-colors duration-state-change hover:bg-light-surface-container-low hover:text-light-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                    notifications
                  </span>
                  {unreadCount > 0 && (
                    <span
                      role="status"
                      aria-hidden="true"
                      className="absolute top-2 right-2 w-2.5 h-2.5 rounded-full bg-light-error"
                    />
                  )}
                </Link>
              )}

              <div className="flex items-center gap-gutter-sm pl-gutter-sm border-l border-light-outline-variant/60">
                <div className="w-9 h-9 rounded-full bg-light-primary-container text-light-on-primary-container flex items-center justify-center font-label text-label-md shrink-0">
                  <span>{getInitials(profile.name)}</span>
                </div>
                <div className="hidden sm:flex flex-col">
                  <span className="font-label text-label-md text-light-on-surface leading-tight">
                    {profile.name}
                  </span>
                  <span className="font-label text-label-sm text-light-on-surface-variant leading-tight">
                    {profile.department_title ? `${profile.department_title} • ` : ''}
                    {profile.role}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Demo Organization Notice (PRD Section 12) */}
        {profile.organization?.is_demo && (
          <div className="bg-accent-container/60 border-b border-light-outline-variant/40 px-gutter-lg py-gutter-xs flex flex-wrap items-center justify-between gap-gutter-sm">
            <span className="font-body text-body-sm text-on-accent-container">
              <strong>Demo Environment:</strong> Viewing sample maintenance records for{' '}
              {orgName} ({location.pathname}).
            </span>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="font-label text-label-sm text-accent hover:underline"
            >
              Switch Demo Role
            </button>
          </div>
        )}

        {/* Help Quick-Guide Banner */}
        {helpOpen && (
          <div className="bg-light-surface-container-low border-b border-light-outline-variant/60 px-gutter-lg py-gutter-md">
            <div className="max-w-7xl mx-auto flex items-start justify-between gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-title text-title-md text-light-primary">
                  FixFlow Quick Guide ({profile.role})
                </span>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Workflow: Report → Classify → Review → Assign → Work → Resolve → Verify → Learn → Analyze.
                  All records are strictly scoped to {orgName}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHelpOpen(false)}
                className="font-label text-label-md text-accent hover:underline shrink-0"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Page Body */}
        <main className="flex-1 p-gutter-lg lg:p-gutter-xl max-w-7xl w-full mx-auto flex flex-col gap-gutter-xl">
          {children}
        </main>
      </div>
    </div>
  );
}
