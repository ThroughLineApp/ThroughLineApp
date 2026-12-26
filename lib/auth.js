import { createContext, useContext, useState, useEffect } from "react";
import supabase from "./supabase";
import { topicsFromProfile } from "./feedUtils";
import { readStoredZip } from "./heroSearch";
import { loadOrCreateProfile, scheduleOutsideAuthLock } from "./authFlow";

export const AuthContext = createContext({});
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser]       = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode]           = useState("signin");
  const [authMessage, setAuthMessage]     = useState(null);
  const [needsZip, setNeedsZip]           = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      setUser(session?.user ?? null);
      if (session?.user) {
        const fetchedProfile = await fetchOrCreateProfile(session.user);
        if (fetchedProfile && !fetchedProfile.zip_code && !readStoredZip()) {
          setNeedsZip(true);
        }
      }
      setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        setUser(session?.user ?? null);
        if (session?.user) {
          const currentUser = session.user;
          // Do not await, and do not return the scheduled promise. Supabase
          // holds its auth lock until this callback finishes. A database call
          // inside the lock deadlocks setSession() on username sign-in.
          scheduleOutsideAuthLock(async () => {
            try {
              const fetchedProfile = await fetchOrCreateProfile(currentUser);
              if (fetchedProfile && !fetchedProfile.zip_code && !readStoredZip()) {
                setNeedsZip(true);
              }
            } catch (err) {
              console.error("Profile fetch failed:", err);
            } finally {
              setLoading(false);
            }
          });
        } else {
          setProfile(null);
          setNeedsZip(false);
          setLoading(false);
        }
      }
    );

    return () => subscription.unsubscribe();
  }, []);

  const fetchOrCreateProfile = async (currentUser) => {
    try {
      const { profile: nextProfile } = await loadOrCreateProfile(supabase, currentUser);
      setProfile(nextProfile);
      return nextProfile;
    } catch (error) {
      console.error("fetchOrCreateProfile error:", error);
      setProfile(null);
      return null;
    }
  };

  const openAuthModal = (mode = "signin", message = null) => {
    setAuthMode(mode === "signup" ? "signup" : "signin");
    setAuthMessage(message || null);
    setShowAuthModal(true);
  };

  const requireAuth = (message) => {
    openAuthModal("signin", message || null);
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setProfile(null);
  };

  const followPolitician = async (id) => {
    if (!user) { requireAuth("Sign in to follow politicians and get alerts."); return false; }
    const current = profile?.followed_politicians || [];
    if (current.includes(id)) return true;
    const updated = [...current, id];
    const { error } = await supabase.from("profiles").update({ followed_politicians: updated }).eq("id", user.id);
    if (!error) setProfile(p => ({ ...p, followed_politicians: updated }));
    return !error;
  };

  const unfollowPolitician = async (id) => {
    if (!user) return false;
    const updated = (profile?.followed_politicians || []).filter(s => s !== id);
    const { error } = await supabase.from("profiles").update({ followed_politicians: updated }).eq("id", user.id);
    if (!error) setProfile(p => ({ ...p, followed_politicians: updated }));
    return !error;
  };

  const followIssue = async (issue) => {
    if (!user) { requireAuth("Sign in to follow issues and get alerts."); return false; }
    const current = topicsFromProfile(profile);
    if (current.includes(issue)) return true;
    const updated = [...current, issue];
    const { error } = await supabase.from("profiles").update({ followed_dimensions: updated }).eq("id", user.id);
    if (!error) setProfile(p => ({ ...p, followed_dimensions: updated }));
    return !error;
  };

  const unfollowIssue = async (issue) => {
    if (!user) return false;
    const updated = topicsFromProfile(profile).filter(i => i !== issue);
    const { error } = await supabase.from("profiles").update({ followed_dimensions: updated }).eq("id", user.id);
    if (!error) setProfile(p => ({ ...p, followed_dimensions: updated }));
    return !error;
  };

  const followDonor = async (pacId) => {
    const id = String(pacId || "").toUpperCase();
    if (!/^C\d{8}$/.test(id)) return false;
    if (!user) { requireAuth("Sign in to follow committees and get updates."); return false; }
    const current = profile?.followed_donors || [];
    if (current.includes(id)) return true;
    const updated = [...current, id];
    const { error } = await supabase.from("profiles").update({ followed_donors: updated }).eq("id", user.id);
    if (!error) setProfile(p => ({ ...p, followed_donors: updated }));
    return !error;
  };

  const isFollowingPolitician = (id) => profile?.followed_politicians?.includes(id) || false;
  const isFollowingIssue = (issue) => topicsFromProfile(profile).includes(issue);
  const isFollowingDonor = (pacId) => (profile?.followed_donors || []).includes(String(pacId || "").toUpperCase());

  const refreshProfile = async () => {
    if (!user) return;
    const { data, error } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .single();
    if (!error && data) setProfile(data);
  };

  return (
    <AuthContext.Provider value={{
      user, profile, loading,
      showAuthModal, setShowAuthModal,
      authMode, setAuthMode,
      authMessage, setAuthMessage,
      openAuthModal, requireAuth, signOut, refreshProfile,
      followPolitician, unfollowPolitician,
      followIssue, unfollowIssue, followDonor,
      isFollowingPolitician, isFollowingIssue, isFollowingDonor,
      needsZip, setNeedsZip,
      supabase,
    }}>
      {children}
    </AuthContext.Provider>
  );
}