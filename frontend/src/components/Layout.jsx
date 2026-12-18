import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

const links = [
  { to: '/pos', label: 'POS', icon: '🧾' },
  { to: '/orders', label: 'Orders', icon: '📋' },
  { to: '/dashboard', label: 'Dashboard', icon: '📊', manager: true },
  { to: '/menu', label: 'Menu', icon: '☕', manager: true },
]

export default function Layout() {
  const { user, logout, isManager } = useAuth()
  const visible = links.filter((l) => !l.manager || isManager)

  return (
    <div className="flex h-screen flex-col md:flex-row">
      <aside className="flex items-center justify-between gap-2 bg-maroon-800 px-3 py-2 text-white md:w-52 md:flex-col md:items-stretch md:justify-start md:gap-6 md:px-4 md:py-6">
        <div className="hidden text-center md:block">
          <div className="text-3xl">🐾</div>
          <div className="font-extrabold tracking-wide text-gold-400">Wildcats Lounge</div>
        </div>
        <nav className="flex gap-1 md:flex-col">
          {visible.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              className={({ isActive }) =>
                `rounded-lg px-3 py-2 text-sm font-semibold transition ${
                  isActive ? 'bg-gold-500 text-maroon-900' : 'hover:bg-maroon-700'
                }`
              }
            >
              <span className="mr-1">{l.icon}</span>
              <span className="hidden sm:inline">{l.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="text-right text-xs md:mt-auto md:text-left">
          <div className="font-semibold">{user.name}</div>
          <div className="text-maroon-100/70">{user.role}</div>
          <button onClick={logout} className="mt-1 text-gold-400 hover:underline">
            Sign out
          </button>
        </div>
      </aside>
      <main className="min-h-0 flex-1 overflow-y-auto p-3 md:p-5">
        <Outlet />
      </main>
    </div>
  )
}
