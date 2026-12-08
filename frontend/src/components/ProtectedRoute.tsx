import { Navigate, Outlet, useLocation } from "react-router-dom";

export function ProtectedRoute() {
  const token = localStorage.getItem("df_session_token");
  const location = useLocation();

  if (!token) {
    // Redirect unauthenticated users to /login preserving the requested path
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <Outlet />;
}
