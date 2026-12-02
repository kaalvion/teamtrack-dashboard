import React from 'react';
import { Search, RotateCcw } from 'lucide-react';
import { TEAM_MEMBERS } from '../utils/teamConstants';

export interface FilterState {
  member: string;
  status: string;
  dateRange: 'today' | 'week' | 'month' | 'all';
  searchQuery: string;
}

interface TaskFiltersProps {
  filters: FilterState;
  onChange: (filters: FilterState) => void;
  onReset: () => void;
  isAdmin?: boolean;
}

export const TaskFilters: React.FC<TaskFiltersProps> = ({ filters, onChange, onReset, isAdmin = false }) => {
  const isFiltered =
    (isAdmin && filters.member !== 'all') ||
    filters.status !== 'all' ||
    filters.dateRange !== 'all' ||
    filters.searchQuery.trim() !== '';

  return (
    <div className="tt-card p-4 sm:p-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-center">
        {/* Search bar */}
        <div className={`relative sm:col-span-2 ${isAdmin ? 'lg:col-span-4' : 'lg:col-span-6'}`}>
          <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-[var(--tt-text-secondary)]">
            <Search className="h-4 w-4" />
          </div>
          <input
            type="text"
            placeholder="Search by title, description or keyword..."
            value={filters.searchQuery}
            onChange={(e) => onChange({ ...filters, searchQuery: e.target.value })}
            className="tt-input w-full py-2 pl-9 pr-3 text-sm"
          />
        </div>

        {/* Member filter (Only shown to Admin) */}
        {isAdmin && (
          <div className="lg:col-span-3">
            <select
              value={filters.member}
              onChange={(e) => onChange({ ...filters, member: e.target.value })}
              className="tt-input w-full py-2 px-3 text-sm"
            >
              <option value="all">All Members (4)</option>
              {TEAM_MEMBERS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Status filter */}
        <div className={isAdmin ? 'lg:col-span-2' : 'lg:col-span-3'}>
          <select
            value={filters.status}
            onChange={(e) => onChange({ ...filters, status: e.target.value })}
            className="tt-input w-full py-2 px-3 text-sm"
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="in-progress">In Progress</option>
            <option value="completed">Completed</option>
          </select>
        </div>

        {/* Date range filter */}
        <div className={isAdmin ? 'lg:col-span-2' : 'lg:col-span-3'}>
          <select
            value={filters.dateRange}
            onChange={(e) =>
              onChange({
                ...filters,
                dateRange: e.target.value as FilterState['dateRange'],
              })
            }
            className="tt-input w-full py-2 px-3 text-sm"
          >
            <option value="all">All Time</option>
            <option value="today">Today</option>
            <option value="week">This Week</option>
            <option value="month">This Month</option>
          </select>
        </div>

        {/* Reset filter button */}
        <div className="flex justify-end lg:col-span-1">
          {isFiltered && (
            <button
              onClick={onReset}
              className="flex items-center gap-1.5 rounded-xl border border-[var(--tt-border)] bg-[var(--tt-bg-main)] px-3 py-2 text-xs font-medium text-[var(--tt-text-secondary)] hover:text-[var(--tt-text-primary)] transition w-full justify-center cursor-pointer"
              title="Reset Filters"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="lg:hidden">Reset</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
