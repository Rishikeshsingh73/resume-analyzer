import React from 'react';
import { useAuth } from '../context/AuthContext';
import {
  SparklesIcon,
  LayoutDashboardIcon,
  UserIcon,
  UploadCloudIcon,
  TargetIcon,
  BriefcaseIcon,
  FileTextIcon
} from './Icons';
import { DashboardLayout } from './ui/DashboardLayout';

export const Navbar = ({ activeTab, setActiveTab, completion = '80%', children }) => {
  const { user, logout, switchRole } = useAuth();

  const navItems = [
    { id: 'overview', label: 'Dashboard', shortLabel: 'Home', icon: LayoutDashboardIcon },
    { id: 'profile', label: 'Profile', shortLabel: 'Profile', icon: UserIcon },
    { id: 'upload', label: 'Resume Upload', shortLabel: 'Resume', icon: UploadCloudIcon },
    { id: 'analysis', label: 'ATS Analysis', shortLabel: 'ATS', icon: TargetIcon },
    { id: 'jobs', label: 'Recommended Jobs', shortLabel: 'Jobs', icon: BriefcaseIcon },
    { id: 'applications', label: 'Applications', shortLabel: 'Applied', icon: FileTextIcon }
  ];

  return (
    <DashboardLayout
      brandTitle="SmartCareer AI"
      brandSubtitle="Candidate Portal"
      brandIcon={<SparklesIcon size={21} />}
      variant="candidate"
      navItems={navItems}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      userName={user?.name || 'Candidate'}
      userMeta={`Profile ${completion} complete`}
      userInitial={user?.name ? user.name.charAt(0).toUpperCase() : 'C'}
      switchRoleLabel="Recruiter View"
      onSwitchRole={() => switchRole('recruiter')}
      onLogout={logout}
      footerText="© 2026 SmartCareer AI • Resume Analyzer & Candidate Intelligence Platform"
    >
      {children}
    </DashboardLayout>
  );
};

export default Navbar;
