/* True on the demo page (demoMem.ts sets it). Small on purpose: the app imports it without loading the demo's memory database. */
export const isDemo = (): boolean => (globalThis as { NSB_DEMO?: boolean }).NSB_DEMO === true;
