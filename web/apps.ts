import type { ComponentType } from 'react';
import type { LucideIcon } from 'lucide-react';

/** What every app's web.tsx default-exports. `icon` is a Lucide icon (https://lucide.dev/icons), drawn
 *  white on `color`; `color` is also the app's accent while it's open. Badge, if given, renders in the
 *  corner of the tile. */
export type WebApp = {
  id: string; name: string; icon: LucideIcon; color: string;
  Page: ComponentType; Badge?: ComponentType;
};

// Every apps/<id>/web.tsx, sorted by id like the server's list.
const modules = import.meta.glob<{ default: WebApp }>('../apps/*/web.tsx', { eager: true });

export const apps: WebApp[] = Object.keys(modules)
  .sort()
  .map((file) => modules[file].default);
