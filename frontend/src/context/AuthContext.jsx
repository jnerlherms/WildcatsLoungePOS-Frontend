import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api, getToken, setToken, setUnauthorizedHandler } from '../lib/api'
import { hasRole, isManagerRole } from '../lib/format'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(() => !!getToken())

  const logout = useCallback(() => {
    setToken(null)
    setUser(null)
  }, [])

  // Any 401 from the API logs the user out automatically.
  useEffect(() => {
    setUnauthorizedHandler(logout)
  }, [logout])

  // Restore the session after a page refresh.
  useEffect(() => {
    if (!getToken()) return
    api
      .session()
      .then(setUser)
      .catch(logout)
      .finally(() => setLoading(false))
  }, [logout])

  const login = useCallback(async (form) => {
    const session = await api.login(form)
    setToken(session.token)
    setUser(session)
    return session
  }, [])

  const value = useMemo(
    () => ({
      user,
      loading,
      login,
      logout,
      isManager: isManagerRole(user?.role),
      isAdmin: hasRole(user?.role, 'ADMIN'),
    }),
    [user, loading, login, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
