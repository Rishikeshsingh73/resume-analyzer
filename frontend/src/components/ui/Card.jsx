import React from 'react';

export const Card = ({ children, className = '', onClick, style, ...rest }) => {
  const interactiveProps = onClick
    ? {
        role: 'button',
        tabIndex: 0,
        onClick,
        onKeyDown: (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onClick(e);
          }
        }
      }
    : {};

  return (
    <div
      className={`card ${onClick ? 'card-interactive' : ''} ${className}`}
      style={style}
      {...interactiveProps}
      {...rest}
    >
      {children}
    </div>
  );
};

export const StatCard = ({
  icon: Icon,
  iconVariant = 'purple',
  label,
  value,
  subtext,
  onClick
}) => {
  const interactiveProps = onClick
    ? {
        role: 'button',
        tabIndex: 0,
        onClick,
        onKeyDown: (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onClick();
          }
        }
      }
    : {};

  return (
    <div
      className={`stat-card`}
      style={!onClick ? { cursor: 'default' } : undefined}
      {...interactiveProps}
    >
      {Icon && (
        <div className={`stat-icon-wrapper stat-icon-${iconVariant}`}>
          <Icon size={22} />
        </div>
      )}
      <div className="stat-content">
        <span className="stat-label">{label}</span>
        <span className="stat-value text-truncate">{value}</span>
        {subtext && <span className="stat-sub">{subtext}</span>}
      </div>
    </div>
  );
};
