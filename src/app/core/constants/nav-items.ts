export interface NavItem {
  labelKey: string;
  route: string;
  icon: string;
  /** Highlight the item for the route and everything below it (default: exact match only). */
  matchPrefix?: boolean;
}

const DASHBOARD: NavItem = { labelKey: 'nav.dashboard', route: '/dashboard', icon: 'pi pi-home' };
const SAVINGS: NavItem = { labelKey: 'nav.savings', route: '/savings', icon: 'pi pi-wallet' };
/** Stays highlighted on the month pages too (`/expenses/2026-12`), so it matches by prefix. */
const EXPENSES: NavItem = {
  labelKey: 'nav.expenses',
  route: '/expenses',
  icon: 'pi pi-receipt',
  matchPrefix: true,
};
const GOALS: NavItem = { labelKey: 'nav.goals', route: '/goals', icon: 'pi pi-flag' };
const LIVE_RATES: NavItem = { labelKey: 'nav.liveRates', route: '/live-rates', icon: 'pi pi-bolt' };
const CONFIGURATIONS: NavItem = {
  labelKey: 'nav.configurations',
  route: '/configurations',
  icon: 'pi pi-sliders-h',
};
const SAVINGS_CALC: NavItem = {
  labelKey: 'nav.savingsCalc',
  route: '/savings-calc',
  icon: 'pi pi-calculator',
};
const SETTINGS: NavItem = { labelKey: 'nav.settings', route: '/settings', icon: 'pi pi-cog' };

/** Primary navigation shown in the header tabs (desktop) and the mobile bottom bar. */
export const TAB_ITEMS: NavItem[] = [DASHBOARD, SAVINGS, EXPENSES, LIVE_RATES, CONFIGURATIONS];

/** Full navigation shown in the side menu (vertical sidebar + hamburger drawer). */
export const SIDE_NAV_ITEMS: NavItem[] = [
  DASHBOARD,
  SAVINGS,
  EXPENSES,
  GOALS,
  LIVE_RATES,
  CONFIGURATIONS,
  SAVINGS_CALC,
  SETTINGS,
];
