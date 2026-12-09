import { createContext } from 'react';

/**
 * Where the side menu draws an item's alert («Sair» failing): a box of the menu outside its
 * scrolling list, so the alert is never clipped by the scroll and can stand above the phone's
 * bar. `null` until the menu has mounted it.
 */
export const MenuAlertSlotContext = createContext<HTMLElement | null>(null);
