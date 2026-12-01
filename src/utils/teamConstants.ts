export const TEAM_MEMBERS = [
  'Harshal Bhagat',
  'Swayam Thakur',
  'Daksh Patil',
  'Atharv Bhagat'
] as const;

export type TeamMemberName = typeof TEAM_MEMBERS[number];

export interface TeamAccountInfo {
  name: string;
  email: string;
  uid?: string; // Optional old UID from email/password phase
  role: 'member' | 'admin';
}

/**
 * Official Allowed Google Accounts (The 5 core team accounts).
 * Keyed by lowercase email for Google Auth allowlisting and role lookups.
 * Kaalvion is the sole admin.
 */
export const ALLOWED_GOOGLE_ACCOUNTS: Record<string, TeamAccountInfo> = {
  'daksh121930@gmail.com': {
    name: 'Daksh Patil',
    email: 'daksh121930@gmail.com',
    role: 'member',
  },
  'swayamthakur369@gmail.com': {
    name: 'Swayam Thakur',
    email: 'swayamthakur369@gmail.com',
    role: 'member',
  },
  'bhagatharshal49@gmail.com': {
    name: 'Harshal Bhagat',
    email: 'bhagatharshal49@gmail.com',
    role: 'member',
  },
  'atharvbhagat1400@gmail.com': {
    name: 'Atharv Bhagat',
    email: 'atharvbhagat1400@gmail.com',
    role: 'member',
  },
  'kaalvion@gmail.com': {
    name: 'Kaalvion',
    email: 'kaalvion@gmail.com',
    role: 'admin',
  },
};

/**
 * Historical email/password accounts preserved for reference and data migration.
 * Do not delete this historical data.
 */
export const HISTORICAL_EMAIL_ACCOUNTS: Record<string, TeamAccountInfo> = {
  'YAeP6c3JHtRj6aJzIUuHLNJsqL13': {
    name: 'Harshal Bhagat',
    email: 'harshal@gmail.com',
    uid: 'YAeP6c3JHtRj6aJzIUuHLNJsqL13',
    role: 'member',
  },
  'ey0O1eJCHxd6Mn2y6KKRYTQvLWh2': {
    name: 'Swayam Thakur',
    email: 'swayam@gmail.com',
    uid: 'ey0O1eJCHxd6Mn2y6KKRYTQvLWh2',
    role: 'member',
  },
  'pYffmarasycB7klDJ1eaGjM9xvo2': {
    name: 'Daksh Patil',
    email: 'daksh@gmail.com',
    uid: 'pYffmarasycB7klDJ1eaGjM9xvo2',
    role: 'member',
  },
  'ml4FyajmXDZqeSYKHy9ycrTtJfU2': {
    name: 'Atharv Bhagat',
    email: 'atharv@gmail.com',
    uid: 'ml4FyajmXDZqeSYKHy9ycrTtJfU2',
    role: 'member',
  },
  'PlOcmP9KKLc1lf8ROjIflAyYcME3': {
    name: 'Kaalvion Admin',
    email: 'kaalvion@gmail.com',
    uid: 'PlOcmP9KKLc1lf8ROjIflAyYcME3',
    role: 'admin',
  },
};

/**
 * Backward-compatible map.
 */
export const OFFICIAL_TEAM_ACCOUNTS: Record<string, TeamAccountInfo> = {
  ...ALLOWED_GOOGLE_ACCOUNTS,
  ...HISTORICAL_EMAIL_ACCOUNTS,
};

/**
 * Check if an email is in the allowed Google list (case-insensitive).
 */
export const isAllowedGoogleEmail = (email?: string | null): boolean => {
  if (!email) return false;
  return Boolean(ALLOWED_GOOGLE_ACCOUNTS[email.toLowerCase().trim()]);
};

/**
 * Map each allowed team member name to their lowercase email address.
 */
export const MEMBER_NAME_TO_EMAIL: Record<string, string> = {
  'Daksh Patil': 'daksh121930@gmail.com',
  'Swayam Thakur': 'swayamthakur369@gmail.com',
  'Harshal Bhagat': 'bhagatharshal49@gmail.com',
  'Atharv Bhagat': 'atharvbhagat1400@gmail.com',
};

/**
 * Get member email from their display name.
 */
export const getEmailByMemberName = (name: string): string | undefined => {
  return MEMBER_NAME_TO_EMAIL[name];
};

/**
 * Get member display name from their email address.
 */
export const getMemberNameByEmail = (email?: string | null): string | undefined => {
  if (!email) return undefined;
  const lower = email.toLowerCase().trim();
  return ALLOWED_GOOGLE_ACCOUNTS[lower]?.name;
};

// Fixed palette colors for consistent member avatars
export const MEMBER_COLORS: Record<string, { bg: string; text: string; ring: string }> = {
  'Harshal Bhagat': { bg: 'bg-indigo-100', text: 'text-indigo-700', ring: 'ring-indigo-300' },
  'Swayam Thakur': { bg: 'bg-emerald-100', text: 'text-emerald-700', ring: 'ring-emerald-300' },
  'Daksh Patil': { bg: 'bg-amber-100', text: 'text-amber-700', ring: 'ring-amber-300' },
  'Atharv Bhagat': { bg: 'bg-purple-100', text: 'text-purple-700', ring: 'ring-purple-300' },
  'Kaalvion Admin': { bg: 'bg-blue-100', text: 'text-blue-700', ring: 'ring-blue-300' },
};

export const getMemberColors = (name: string) => {
  return MEMBER_COLORS[name] || { bg: 'bg-slate-100', text: 'text-slate-700', ring: 'ring-slate-300' };
};

export const getInitials = (name: string): string => {
  if (!name) return '??';
  return name
    .split(' ')
    .filter(Boolean)
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
};
