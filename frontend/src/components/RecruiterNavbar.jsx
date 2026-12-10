import React from 'react';
import { useAuth } from '../context/AuthContext';
import {
  BriefcaseIcon,
  BuildingIcon,
  UsersIcon,
  LayoutDashboardIcon
} from './Icons';
import { DashboardLayout } from './ui/DashboardLayout';

export const RecruiterNavbar = ({
  activeTab,
  setActiveTab,
  companyName = '',
  children
}) => {
  const { user, logout } = useAuth();

  const navItems = [
    { id: 'overview', label: 'Overview', shortLabel: 'Home', icon: LayoutDashboardIcon },
    { id: 'company', label: 'Company Profile', shortLabel: 'Company', icon: BuildingIcon },
    { id: 'jobs', label: 'Manage Jobs', shortLabel: 'Jobs', icon: BriefcaseIcon },
    { id: 'applicants', label: 'Received Applications', shortLabel: 'Applicants', icon: UsersIcon }
  ];

  return (
    <DashboardLayout
      brandTitle="SmartRecruit AI"
      brandSubtitle="Employer Dashboard"
      brandIcon={<BriefcaseIcon size={21} />}
      variant="recruiter"
      navItems={navItems}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      userName={user?.name || 'Recruiter'}
      userMeta={companyName || user?.companyName || 'Set Company Profile'}
      userInitial={user?.name ? user.name.charAt(0).toUpperCase() : 'R'}
      onLogout={logout}
      footerText="© 2026 SmartRecruit AI • Intelligent Talent Screening & Match Scoring"
    >
      {children}
    </DashboardLayout>
  );
};

export default RecruiterNavbar;
