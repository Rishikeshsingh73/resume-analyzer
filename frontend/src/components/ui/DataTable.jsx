import React, { useState, useMemo } from 'react';
import { ArrowUpDownIcon, ArrowUpIcon, ArrowDownIcon, InboxIcon } from '../Icons';
import { TableSkeleton, EmptyState } from './StateFeedback';

/**
 * Responsive sortable table that automatically renders a clean table on desktop
 * and structured stacked cards on mobile screens.
 */
export const DataTable = ({
  columns = [],
  data = [],
  keyField = 'id',
  loading = false,
  toolbar = null,
  emptyTitle = 'No records found',
  emptyDescription = '',
  emptyAction = null,
  initialSort = { key: '', direction: 'desc' },
  footerText = null
}) => {
  const [sortConfig, setSortConfig] = useState(initialSort);

  const handleSort = (col) => {
    if (!col.sortable) return;
    setSortConfig((prev) => {
      if (prev.key === col.key) {
        return { key: col.key, direction: prev.direction === 'asc' ? 'desc' : 'asc' };
      }
      return { key: col.key, direction: 'desc' };
    });
  };

  const sortedData = useMemo(() => {
    if (!sortConfig.key) return data;
    const col = columns.find((c) => c.key === sortConfig.key);
    if (!col) return data;

    const copy = [...data];
    copy.sort((a, b) => {
      const rawA = col.sortValue ? col.sortValue(a) : a[col.key];
      const rawB = col.sortValue ? col.sortValue(b) : b[col.key];

      if (rawA === rawB) return 0;
      if (rawA === null || rawA === undefined) return 1;
      if (rawB === null || rawB === undefined) return -1;

      const comparison =
        typeof rawA === 'number' && typeof rawB === 'number'
          ? rawA - rawB
          : String(rawA).localeCompare(String(rawB));

      return sortConfig.direction === 'asc' ? comparison : -comparison;
    });
    return copy;
  }, [data, columns, sortConfig]);

  if (loading) {
    return <TableSkeleton rows={5} columns={Math.min(columns.length || 4, 6)} />;
  }

  return (
    <div className="card table-card">
      {toolbar && <div className="table-toolbar">{toolbar}</div>}

      {sortedData.length === 0 ? (
        <EmptyState
          icon={InboxIcon}
          title={emptyTitle}
          description={emptyDescription}
          action={emptyAction}
          className="borderless-empty"
        />
      ) : (
        <>
          {/* Desktop & Tablet Table */}
          <div className="table-responsive desktop-table-view">
            <table className="portal-table">
              <thead>
                <tr>
                  {columns.map((col) => {
                    const isSorted = sortConfig.key === col.key;
                    return (
                      <th
                        key={col.key}
                        style={col.align ? { textAlign: col.align } : undefined}
                        aria-sort={
                          col.sortable
                            ? isSorted
                              ? sortConfig.direction === 'asc'
                                ? 'ascending'
                                : 'descending'
                              : 'none'
                            : undefined
                        }
                      >
                        {col.sortable ? (
                          <button
                            type="button"
                            className="th-sort-btn"
                            onClick={() => handleSort(col)}
                          >
                            <span>{col.label}</span>
                            {isSorted ? (
                              sortConfig.direction === 'asc' ? (
                                <ArrowUpIcon size={14} className="text-accent" />
                              ) : (
                                <ArrowDownIcon size={14} className="text-accent" />
                              )
                            ) : (
                              <ArrowUpDownIcon size={13} className="text-muted" />
                            )}
                          </button>
                        ) : (
                          col.label
                        )}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {sortedData.map((row, idx) => (
                  <tr key={row[keyField] ?? idx} className="table-row-hover">
                    {columns.map((col) => (
                      <td
                        key={col.key}
                        style={col.align ? { textAlign: col.align } : undefined}
                      >
                        {col.render ? col.render(row) : row[col.key]}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Responsive Card View */}
          <div className="mobile-table-cards">
            {sortedData.map((row, idx) => (
              <div key={row[keyField] ?? idx} className="mobile-table-card">
                {columns.map((col) => (
                  <div key={col.key} className="mobile-table-row">
                    <span className="mobile-table-label">{col.mobileLabel || col.label}</span>
                    <div style={{ textAlign: 'right' }}>
                      {col.render ? col.render(row) : row[col.key]}
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>

          {footerText && <div className="table-footer">{footerText}</div>}
        </>
      )}
    </div>
  );
};
