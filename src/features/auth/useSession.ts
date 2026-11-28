import { useContext } from 'react';

import { SessionContext, type SessionContextValue } from './sessionContext';

export function useSession(): SessionContextValue {
  const value = useContext(SessionContext);

  if (value === null) {
    throw new Error('useSession must be used inside AuthProvider');
  }
  return value;
}
