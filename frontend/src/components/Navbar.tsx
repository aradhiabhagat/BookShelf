import { Link, useNavigate } from "react-router-dom";
import { useAuthStore } from "../store/authStore";

export default function Navbar() {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/");
  };

  return (
    <header className="sticky top-0 z-30 border-b border-gray-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-4 px-4 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-2 font-bold text-brand-700 text-lg">
          <span>📚</span>
          <span>Bookshelf</span>
        </Link>

        <nav className="flex flex-1 items-center gap-1 pl-4">
          <Link to="/browse" className="btn-ghost text-sm">Browse</Link>
        </nav>

        <div className="flex items-center gap-2">
          {user ? (
            <>
              {user.is_admin && (
                <Link to="/admin" className="btn-ghost text-sm text-amber-700">Admin</Link>
              )}
              <Link to="/profile" className="btn-ghost text-sm">{user.username}</Link>
              <button onClick={handleLogout} className="btn-outline text-sm">Sign out</button>
            </>
          ) : (
            <>
              <Link to="/login" className="btn-ghost text-sm">Sign in</Link>
              <Link to="/register" className="btn-primary text-sm">Get started</Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
