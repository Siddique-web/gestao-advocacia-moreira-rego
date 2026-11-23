import { createContext, createElement, useContext, useSyncExternalStore, type ReactNode } from 'react';
import type { AppStore, AppState } from './store';
import { can, type Action, type Resource } from './rbac';

const Ctx = createContext<AppStore | null>(null);

export function StoreProvider({ store, children }: { store: AppStore; children: ReactNode }) {
  return createElement(Ctx.Provider, { value: store }, children);
}
export function useStore(): AppStore {
  const s = useContext(Ctx);
  if (!s) throw new Error('StoreProvider em falta');
  return s;
}
export function useAppState(): AppState {
  const s = useStore();
  return useSyncExternalStore(s.subscribe, s.getState, s.getState);
}
export const useDb = () => useAppState().data;
export const useSession = () => useAppState().session;
export function usePermission() {
  const role = useSession()?.role;
  return (resource: Resource, action: Action = 'read') => can(role, resource, action);
}
