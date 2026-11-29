import { isSupabaseConfigured, supabase } from "./supabase";

export const authenticatedFetch = async (input, init = {}) => {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error("Supabase authentication is not configured.");
  }

  const { data, error } = await supabase.auth.getSession();
  if (error) {
    throw error;
  }

  if (!data.session) {
    throw new Error("Your session has expired. Please sign in again.");
  }

  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${data.session.access_token}`);

  return fetch(input, {
    ...init,
    headers,
  });
};
