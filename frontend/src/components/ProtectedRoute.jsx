import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { FullPageSpinner } from './ui'

export default function ProtectedRoute({ children, manager = false }) {
  const { user, loading, isManager } = useAuth()
  if (loading) return <FullPageSpinner />
  if (!user) return <Navigate to="/login" replace />
  if (manager && !isManager) return <Navigate to="/pos" replace />
  return children
}
