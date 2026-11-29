import { useEffect, useState } from "react";

import { isSupabaseConfigured, supabase } from "../lib/supabase";
import { AuthContext } from "./auth";

export const AuthProvider = ({ children }) => {
  const [session, setSession] = useState(null);
  const [isLoading, setIsLoading] = useState(isSupabaseConfigured);
  const [authError, setAuthError] = useState("");

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return undefined;

    let isMounted = true;

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!isMounted) return;

        if (error) {
          setAuthError(error.message);
        } else {
          setSession(data.session);
        }

        setIsLoading(false);
      })
      .catch((error) => {
        if (!isMounted) return;
        setAuthError(error.message || "Unable to check your sign-in.");
        setIsLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setAuthError("");
      setIsLoading(false);
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const signIn = async (email, password) => {
    if (!supabase) {
      throw new Error("Supabase authentication is not configured.");
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) throw error;
    setSession(data.session);
    return data;
  };

  const signUp = async (email, password) => {
    if (!supabase) {
      throw new Error("Supabase authentication is not configured.");
    }

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: window.location.origin,
      },
    });

    if (error) throw error;
    if (data.session) {
      setSession(data.session);
    }
    return data;
  };

  const signOut = async () => {
    if (!supabase) {
      throw new Error("Supabase authentication is not configured.");
    }

    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    setSession(null);
  };

  const value = {
    session,
    user: session?.user ?? null,
    isLoading,
    authError,
    isConfigured: isSupabaseConfigured,
    signIn,
    signUp,
    signOut,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
