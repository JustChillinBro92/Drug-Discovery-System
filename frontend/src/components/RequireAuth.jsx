import { Navigate, Outlet, useLocation } from "react-router-dom";

import { useAuth } from "../context/auth";

const RequireAuth = () => {
  const { session, isLoading, authError } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <main className="auth-loading" aria-live="polite">
        Checking your sign-in...
      </main>
    );
  }

  if (authError && !session) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location, authError }}
      />
    );
  }

  if (!session) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
};

export default RequireAuth;
