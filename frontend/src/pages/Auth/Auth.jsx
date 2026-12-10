import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { FlaskConical, LockKeyhole, Mail } from "lucide-react";

import { useAuth } from "../../context/auth";
import "./Auth.css";

const Auth = () => {
  const { isConfigured, signIn, signUp } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mode, setMode] = useState("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(location.state?.authError || "");
  const [notice, setNotice] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const continueTo = location.state?.from?.pathname || "/";
  const isSigningUp = mode === "sign-up";

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setNotice("");
    setIsSubmitting(true);

    try {
      if (isSigningUp) {
        const result = await signUp(email.trim(), password);
        if (result.session) {
          navigate(continueTo, { replace: true });
        } else {
          setNotice("Check your email for a link to confirm your account.");
        }
      } else {
        await signIn(email.trim(), password);
        navigate(continueTo, { replace: true });
      }
    } catch (authFailure) {
      setError(authFailure.message || "Unable to complete sign-in.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="auth-page">
      <section className="auth-card">
        <h1 className="auth-welcome">
          <span className="auth-brand-icon">
            <FlaskConical size={22} />
          </span>
          {isSigningUp ? "Create your account" : "Welcome back"}
        </h1>
        <p className="auth-description">
          {isSigningUp
            ? "Create an account to save your research activity."
            : "Sign in to continue to your research workspace."}
        </p>

        {!isConfigured ? (
          <div className="auth-message error" role="alert">
            Unable to reach backend!
          </div>
        ) : (
          <>
            <form className="auth-form" onSubmit={handleSubmit}>
              <label>
                Email
                <span className="auth-input">
                  <Mail size={17} aria-hidden="true" />
                  <input
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    required
                  />
                </span>
              </label>

              <label>
                Password
                <span className="auth-input">
                  <LockKeyhole size={17} aria-hidden="true" />
                  <input
                    type="password"
                    autoComplete={
                      isSigningUp ? "new-password" : "current-password"
                    }
                    minLength={8}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                  />
                </span>
              </label>

              {error && (
                <div className="auth-message error" role="alert">
                  {error}
                </div>
              )}
              {notice && (
                <div className="auth-message success" role="status">
                  {notice}
                </div>
              )}

              <div className="auth-submit-box">
                <button
                  className="auth-submit"
                  type="submit"
                  disabled={isSubmitting}
                >
                  {isSubmitting
                    ? "Please wait..."
                    : isSigningUp
                      ? "Create account"
                      : "Sign in"}
                </button>
              </div>
            </form>

            <p className="auth-switch">
              {isSigningUp
                ? "Already have an account?"
                : "New to Drug Discovery AI?"}{" "}
              <button
                type="button"
                onClick={() => {
                  setMode(isSigningUp ? "sign-in" : "sign-up");
                  setError("");
                  setNotice("");
                }}
              >
                {isSigningUp ? "Sign in" : "Create account"}
              </button>
            </p>
          </>
        )}
      </section>
    </main>
  );
};

export default Auth;
