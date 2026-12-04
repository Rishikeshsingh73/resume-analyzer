import React, { useState, useEffect } from 'react';
import { MenuIcon, XIcon, LogOutIcon, RefreshCwIcon } from '../Icons';

/**
 * Responsive dashboard layout shell featuring:
 * - Fixed desktop sidebar with keyboard-accessible tab navigation
 * - Collapsible mobile/tablet slide-over navigation drawer
 * - Sticky top header with active view title and role indicator
 * - Compact mobile bottom quick-nav bar for primary sections
 */
export const DashboardLayout = ({
  brandTitle,
  brandSubtitle,
  brandIcon,
  variant = 'candidate',
  navItems = [],
  activeTab,
  onSelectTab,
  userName,
  userMeta,
  userInitial,
  switchRoleLabel,
  onSwitchRole,
  onLogout,
  footerText,
  children
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const activeItem = navItems.find((item) => item.id === activeTab) || navItems[0];

  useEffect(() => {
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, []);

  const handleNavClick = (tabId) => {
    onSelectTab(tabId);
    setMobileMenuOpen(false);
  };

  const quickNavItems = navItems.slice(0, 4);

  return (
    <div className={`dashboard-shell ${variant === 'recruiter' ? 'recruiter-portal-layout' : ''}`}>
      {/* Mobile Drawer Backdrop */}
      <div
        className={`sidebar-backdrop ${mobileMenuOpen ? 'open' : ''}`}
        onClick={() => setMobileMenuOpen(false)}
        aria-hidden="true"
      />

      {/* Responsive Sidebar */}
      <aside
        id="portal-sidebar"
        className={`dashboard-sidebar ${mobileMenuOpen ? 'open' : ''}`}
        aria-label={`${brandTitle} Navigation`}
      >
        <div className="sidebar-header">
          <button
            type="button"
            className="brand"
            onClick={() => handleNavClick(navItems[0]?.id || 'overview')}
          >
            <div className={`brand-icon ${variant === 'recruiter' ? 'recruiter-brand-icon' : ''}`}>
              {brandIcon}
            </div>
            <div>
              <div className="brand-title">{brandTitle}</div>
              <div className={`brand-subtitle ${variant === 'recruiter' ? 'recruiter-subtitle' : ''}`}>
                {brandSubtitle}
              </div>
            </div>
          </button>

          <button
            type="button"
            className="sidebar-close-btn"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
          >
            <XIcon size={18} />
          </button>
        </div>

        <nav className="sidebar-nav" role="tablist" aria-label="Workspace sections">
          <div className="sidebar-section-label">Workspace</div>
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`sidebar-nav-btn ${isActive ? 'active' : ''}`}
                onClick={() => handleNavClick(item.id)}
              >
                {Icon && <Icon size={18} />}
                <span className="sidebar-nav-label">{item.label}</span>
                {item.badge !== undefined && item.badge !== null && (
                  <span className="sidebar-nav-badge">{item.badge}</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-user-card">
            <div className={`avatar-circle ${variant === 'recruiter' ? 'recruiter-avatar' : ''}`}>
              {userInitial}
            </div>
            <div className="user-meta">
              <span className="user-name">{userName}</span>
              <span className={`profile-comp-badge ${variant === 'recruiter' ? 'text-accent' : ''}`}>
                {userMeta}
              </span>
            </div>
          </div>

          <div className="sidebar-actions-row">
            {onSwitchRole && (
              <button
                type="button"
                className="switch-role-btn"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onSwitchRole();
                }}
                title={switchRoleLabel}
              >
                <RefreshCwIcon size={14} />
                <span>{switchRoleLabel}</span>
              </button>
            )}
            <button
              type="button"
              className="btn-logout"
              onClick={onLogout}
              title="Sign out of portal"
              aria-label="Sign out"
            >
              <LogOutIcon size={17} />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="dashboard-workspace">
        <header className="dashboard-topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={mobileMenuOpen}
              aria-controls="portal-sidebar"
            >
              <MenuIcon size={20} />
            </button>
            <div className="topbar-breadcrumb">
              <span className="topbar-kicker">{brandSubtitle}</span>
              <span className="topbar-title">{activeItem?.label || 'Dashboard'}</span>
            </div>
          </div>

          <div className="topbar-right">
            <span className="topbar-role-pill">
              {variant === 'recruiter' ? 'Employer Mode' : 'Candidate Mode'}
            </span>
          </div>
        </header>

        <main className="portal-main">{children}</main>

        <footer className="portal-footer">
          <p>{footerText}</p>
        </footer>
      </div>

      {/* Mobile Bottom Quick Navigation */}
      <nav className="mobile-bottom-nav" aria-label="Quick mobile navigation">
        {quickNavItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`mobile-bottom-btn ${isActive ? 'active' : ''}`}
              onClick={() => handleNavClick(item.id)}
            >
              {Icon && <Icon size={18} />}
              <span>{item.shortLabel || item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
