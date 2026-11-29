import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { Bell, CircleUser, FlaskConical, LogOut } from "lucide-react";

import { useAuth } from "../../context/auth";

import './Navbar.css';


const Navbar = () => {
  const [currentTab, setCurrentTab] = useState("active");
  const [signOutError, setSignOutError] = useState("");
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  const handleTabClick = (tabId) => {
    setCurrentTab(tabId);
  };

  const handleSignOut = async () => {
    setSignOutError("");
    try {
      await signOut();
      navigate("/login", { replace: true });
    } catch (error) {
      setSignOutError(error.message || "Unable to sign out.");
    }
  };

  return (
    <nav className="drug-navbar">
      <div className="navbar-left">
        <button
          type="button"
          className={`navbar-tab ${currentTab === "active" ? "active" : ""}`}
          onClick={() => handleTabClick("active")}
        >
          <span>Active Session</span>
          {currentTab === "active" && <div className="tab-underline" />}
        </button>

        <button
          type="button"
          className={`navbar-tab ${currentTab === "past" ? "active" : ""}`}
          onClick={() => handleTabClick("past")}
        >
          <span>Past Sessions</span>
          {currentTab === "past" && <div className="tab-underline" />}
        </button>
      </div>

      <div className="navbar-right">
        <div className="navbar-divider" />
        <button
          type="button"
          className="navbar-icon-btn"
          aria-label="Notifications"
        >
          <Bell size={20} strokeWidth={1.75} />
        </button>

        <button
          type="button"
          className="navbar-icon-btn"
          aria-label="Laboratory / Compounds"
        >
          <FlaskConical size={20} strokeWidth={1.75} />
        </button>

        <div className="navbar-user">
          <CircleUser size={21} strokeWidth={1.75} />
          <span>{user?.email}</span>
        </div>
        <button
          type="button"
          className="navbar-icon-btn navbar-sign-out"
          aria-label="Sign out"
          onClick={handleSignOut}
        >
          <LogOut size={18} strokeWidth={1.75} />
        </button>
      </div>
      {signOutError && (
        <span className="navbar-auth-error" role="alert">
          {signOutError}
        </span>
      )}
    </nav>
  );
};

export default Navbar;