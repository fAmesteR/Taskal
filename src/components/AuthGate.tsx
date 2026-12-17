import { Fragment, useEffect, useState } from "react";
import { onAuthStateChanged, User } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { Navigate, useLocation } from "react-router-dom";
import { setOwner } from "@/lib/storage";

export default function AuthGate({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const location = useLocation();

  useEffect(() => {
    return onAuthStateChanged(auth, (u) => {
      if (u) setOwner(u.uid); // before any page reads its data
      setUser(u);
      setLoading(false);
    });
  }, []);

  if (loading)
    return (
      <div role="status" className="grid min-h-screen place-items-center">
        <span className="font-num text-2xl tracking-wide text-primary motion-safe:animate-pulse">TASKAL</span>
        <span className="sr-only">Loading</span>
      </div>
    );

  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;

  // Keyed so another account signing in (from a second tab, say) reloads every page.
  return <Fragment key={user.uid}>{children}</Fragment>;
}
