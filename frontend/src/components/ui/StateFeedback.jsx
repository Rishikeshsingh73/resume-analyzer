import React from 'react';
import { InboxIcon } from '../Icons';

export const EmptyState = ({
  icon: Icon = InboxIcon,
  title,
  description,
  action,
  secondaryAction,
  className = ''
}) => (
  <div className={`card empty-state ${className}`}>
    <div className="empty-state-icon">
      <Icon size={28} />
    </div>
    <h3 className="empty-state-title">{title}</h3>
    {description && <p className="empty-state-desc">{description}</p>}
    {(action || secondaryAction) && (
      <div className="empty-state-actions">
        {action}
        {secondaryAction}
      </div>
    )}
  </div>
);

export const Skeleton = ({ className = '', style = {} }) => (
  <div className={`skeleton ${className}`} style={style} aria-hidden="true" />
);

export const DashboardSkeleton = ({ label = 'Loading dashboard...' }) => (
  <div className="section-container" aria-busy="true" aria-label={label}>
    <div className="card" style={{ padding: '26px' }}>
      <Skeleton style={{ width: '140px', height: '22px', borderRadius: '999px', marginBottom: '12px' }} />
      <Skeleton className="skeleton-title" style={{ marginBottom: '10px' }} />
      <Skeleton className="skeleton-line" style={{ maxWidth: '520px', marginBottom: '18px' }} />
      <div style={{ display: 'flex', gap: '10px' }}>
        <Skeleton style={{ width: '130px', height: '36px', borderRadius: '10px' }} />
        <Skeleton style={{ width: '160px', height: '36px', borderRadius: '10px' }} />
      </div>
    </div>

    <div className="stats-grid">
      {[0, 1, 2, 3].map((idx) => (
        <div key={idx} className="stat-card" style={{ cursor: 'default' }}>
          <Skeleton style={{ width: '48px', height: '48px', borderRadius: '12px', flexShrink: 0 }} />
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <Skeleton className="skeleton-line-sm" />
            <Skeleton style={{ width: '50%', height: '24px' }} />
            <Skeleton className="skeleton-line-sm" style={{ width: '75%' }} />
          </div>
        </div>
      ))}
    </div>

    <div className="dashboard-columns">
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <Skeleton className="skeleton-title" />
        {[0, 1, 2].map((row) => (
          <div key={row} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', padding: '12px', borderRadius: '10px', border: '1px solid var(--border)' }}>
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <Skeleton className="skeleton-line" style={{ width: '55%' }} />
              <Skeleton className="skeleton-line-sm" style={{ width: '38%' }} />
            </div>
            <Skeleton className="skeleton-pill" />
          </div>
        ))}
      </div>
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <Skeleton className="skeleton-title" />
        {[0, 1, 2, 3].map((row) => (
          <div key={row} style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', paddingBottom: '10px', borderBottom: '1px dashed var(--border)' }}>
            <Skeleton className="skeleton-line-sm" style={{ width: '32%' }} />
            <Skeleton className="skeleton-line-sm" style={{ width: '42%' }} />
          </div>
        ))}
      </div>
    </div>
  </div>
);

export const TableSkeleton = ({ rows = 5, columns = 5 }) => (
  <div className="card table-card" aria-busy="true" aria-label="Loading table data">
    <div className="table-toolbar">
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        {[0, 1, 2, 3].map((pill) => (
          <Skeleton key={pill} className="skeleton-pill" />
        ))}
      </div>
      <Skeleton style={{ width: '210px', height: '36px', borderRadius: '10px' }} />
    </div>
    <div style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
      {Array.from({ length: rows }).map((_, rIdx) => (
        <div key={rIdx} style={{ display: 'grid', gridTemplateColumns: `repeat(${columns}, 1fr)`, gap: '16px', alignItems: 'center' }}>
          {Array.from({ length: columns }).map((__, cIdx) => (
            <Skeleton key={cIdx} className="skeleton-line" style={{ width: cIdx === 0 ? '85%' : '65%' }} />
          ))}
        </div>
      ))}
    </div>
  </div>
);

export const CardsSkeleton = ({ count = 4 }) => (
  <div className="jobs-grid" aria-busy="true" aria-label="Loading cards">
    {Array.from({ length: count }).map((_, idx) => (
      <div key={idx} className="card" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <Skeleton className="skeleton-title" style={{ width: '75%' }} />
            <Skeleton className="skeleton-line-sm" style={{ width: '45%' }} />
          </div>
          <Skeleton className="skeleton-pill" />
        </div>
        <Skeleton className="skeleton-line" />
        <Skeleton className="skeleton-line-sm" style={{ width: '80%' }} />
        <div style={{ display: 'flex', gap: '6px', marginTop: '6px' }}>
          <Skeleton className="skeleton-pill" style={{ width: '64px', height: '22px' }} />
          <Skeleton className="skeleton-pill" style={{ width: '72px', height: '22px' }} />
          <Skeleton className="skeleton-pill" style={{ width: '58px', height: '22px' }} />
        </div>
        <div style={{ display: 'flex', gap: '10px', marginTop: '8px' }}>
          <Skeleton style={{ width: '90px', height: '34px' }} />
          <Skeleton style={{ flex: 1, height: '34px' }} />
        </div>
      </div>
    ))}
  </div>
);

export const ProfileSkeleton = () => (
  <div className="section-container" aria-busy="true" aria-label="Loading profile">
    <div className="profile-grid">
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <Skeleton className="skeleton-title" />
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <Skeleton className="skeleton-line-sm" style={{ width: '28%' }} />
            <Skeleton style={{ height: '40px', width: '100%' }} />
          </div>
        ))}
      </div>
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <Skeleton className="skeleton-title" />
        <Skeleton className="skeleton-line" />
        <Skeleton style={{ height: '40px', width: '100%' }} />
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {[0, 1, 2, 3, 4].map((p) => (
            <Skeleton key={p} className="skeleton-pill" />
          ))}
        </div>
      </div>
    </div>
  </div>
);

export const AnalysisSkeleton = () => (
  <div className="section-container" aria-busy="true" aria-label="Loading ATS analysis">
    <div className="analysis-summary-grid">
      <div className="card score-gauge-card" style={{ gap: '16px' }}>
        <Skeleton style={{ width: '140px', height: '140px', borderRadius: '50%' }} />
        <Skeleton className="skeleton-title" style={{ width: '60%' }} />
        <Skeleton className="skeleton-line" style={{ width: '85%' }} />
      </div>
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
        <Skeleton className="skeleton-title" />
        {[0, 1, 2, 3].map((i) => (
          <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <Skeleton className="skeleton-line-sm" style={{ width: '50%' }} />
            <Skeleton style={{ height: '10px', width: '100%' }} />
          </div>
        ))}
      </div>
    </div>
  </div>
);
