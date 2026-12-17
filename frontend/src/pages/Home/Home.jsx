import { useContext, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  RotateCwClock,
  CircleFadingPlus,
  Search,
  Bot,
  BookOpenText,
  Microscope,
  FolderOpen,
  X,
  PlayIcon,
} from "lucide-react";

import { StoreContext } from "../../context/storeContext";
import { authenticatedFetch } from "../../lib/api";

import "./Home.css";

const formatUpdatedAt = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Unknown"
    : date.toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
};

const Home = () => {
  const navigate = useNavigate();
  const {
    backendUrl,
    conversationId,
    conversationSessions,
    conversationSessionsLoading,
    conversationSessionsError,
    refreshConversationSessions,
    resumeConversation,
  } = useContext(StoreContext);
  const [search, setSearch] = useState("");
  const [resumingId, setResumingId] = useState("");
  const [error, setError] = useState("");
  const [availablePapers, setAvailablePapers] = useState(null);

  useEffect(() => {
    let active = true;
    refreshConversationSessions().catch((refreshError) => {
      if (active) setError(refreshError.message);
    });

    return () => {
      active = false;
    };
  }, [refreshConversationSessions]);

  useEffect(() => {
    let active = true;

    const loadLiteratureStats = async () => {
      try {
        const response = await authenticatedFetch(
          `${backendUrl}/literature/stats`,
        );
        let stats;
        try {
          stats = await response.json();
        } catch {
          throw new Error("The backend returned invalid literature statistics.");
        }
        if (!response.ok) {
          throw new Error(
            stats?.detail || "Unable to load indexed literature count.",
          );
        }
        if (
          !Number.isInteger(stats?.global_active_papers) ||
          stats.global_active_papers < 0
        ) {
          throw new Error("The backend returned invalid literature statistics.");
        }
        if (active) setAvailablePapers(stats.global_active_papers);
      } catch (statsError) {
        if (active) {
          setError(
            statsError instanceof TypeError
              ? "Cannot reach the backend."
              : statsError.message,
          );
        }
      }
    };

    void loadLiteratureStats();
    return () => {
      active = false;
    };
  }, [backendUrl]);

  const activeSession = conversationSessions.find(
    (session) => session.conversation_id === conversationId,
  );
  const filteredSessions = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    if (!normalizedSearch) return conversationSessions;
    return conversationSessions.filter((session) =>
      `${session.title} ${session.conversation_id}`
        .toLowerCase()
        .includes(normalizedSearch),
    );
  }, [conversationSessions, search]);

  const handleResume = async (sessionId) => {
    if (resumingId) return;
    setError("");
    setResumingId(sessionId);
    try {
      await resumeConversation(sessionId);
    } catch (resumeError) {
      setError(
        resumeError instanceof TypeError
          ? "Cannot reach the backend."
          : resumeError.message,
      );
    } finally {
      setResumingId("");
    }
  };

  return (
    <main className="compound-analysis literature-analysis home-dashboard">
      <header className="compound-card literature-card">
        <div className="compound-header">
          <div>
            <div className="route">
              <span>MAIN CONSOLE</span>
              <span>/</span>
              <strong>DASHBOARD</strong>
            </div>
            <h1>Welcome Back, Dr. Rostova</h1>
            <p>
              Continue your latest research session or choose one from your
              recent sessions.
            </p>
          </div>


        </div>
      </header>

      <section className="aggregation-card session-card">
        <div className="session-header">
          <div className="session-state">
            <h4>
              <RotateCwClock size={14} />
              {activeSession ? "IN PROGRESS" : "NO ACTIVE SESSION"}
            </h4>
          </div>
          <div className="session-id">
            SESSION ID : <p>{activeSession?.conversation_id ?? "Not started"}</p>
          </div>
        </div>

        <div className="session">
          <div className="details">
            <div className="research-topic">
              <h2>
                {activeSession?.title ??
                  (conversationSessionsLoading
                    ? "Loading your latest session..."
                    : "Your current session will appear here")}
              </h2>
            </div>

            <div className="state">
              <div className="items">
                <h4>
                  ACTIVE
                  <br />
                  COMPOUNDS
                </h4>
                <h3>{activeSession?.analyzed_compounds ?? 0}</h3>
                <h5>Structures</h5>
              </div>
              <div className="items">
                <h4>
                  CITED
                  <br />
                  PAPERS
                </h4>
                <h3>{activeSession?.cited_papers ?? 0}</h3>
                <h5>Sources</h5>
              </div>
              <div className="items">
                <h4>
                  INDEXED
                  <br />
                  CHUNKS
                </h4>
                <h3>{activeSession?.indexed_chunks ?? 0}</h3>
                <h5>Chunks added</h5>
              </div>
              <div className="items">
                <h4>
                  LITERATURE
                  <br />
                  AVAILABLE
                </h4>
                <h3>{availablePapers ?? "—"}</h3>
                <h5>Papers</h5>
              </div>
            </div>
          </div>

          <div className="navs">
            <button type="button" onClick={() => navigate("/assistant")}>
              <Bot size={17} />
              Utilize Agent Mode
            </button>
            <button
              type="button"
              onClick={() => navigate("/literature-retrieval")}
            >
              <BookOpenText size={17} />
              Retrieve Literature
            </button>
            <button
              type="button"
              onClick={() => navigate("/compound-analysis")}
            >
              <Microscope size={17} />
              Analyze Compounds
            </button>
          </div>
        </div>
      </section>

      <section className="past-sessions-card recent-compounds-card recent-sessions-card">
        <div className="past-sessions-header compounds-heading">
          <div className="header compounds-title">
            <FolderOpen size={18} color="#0649db" />
            <h4>Recent Sessions</h4>
            <span>
              {filteredSessions.length} of {conversationSessions.length}
            </span>
          </div>

          <div className="search compound-input">
            <Search size={17} />
            <input
              type="text"
              placeholder="Filter Sessions"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Filter recent sessions"
            />
            <button
              type="button"
              className="clear-input"
              onClick={() => setSearch("")}
              aria-label="Clear session search"
              disabled={!search}
            >
              <X size={17} />
            </button>
          </div>
        </div>

        <div className="session-headings grid-headings">
          <p>SESSION TITLE &amp; ID</p>
          <p>COMPOUNDS</p>
          <p>CITED PAPERS</p>
          <p>RETRIEVED CHUNKS</p>
          <p>UPDATED</p>
          <p>ACTIONS</p>
        </div>

        <div className="session-list list">
          {conversationSessionsLoading ? (
            <p className="recent-sessions-message" role="status">
              Loading recent sessions...
            </p>
          ) : conversationSessionsError ? (
            <p className="recent-sessions-message" role="alert">
              {conversationSessionsError}
            </p>
          ) : filteredSessions.length > 0 ? (
            filteredSessions.map((session) => (
              <div className="list-item" key={session.conversation_id}>
                <div className="item">
                  <h5>{session.title}</h5>
                  <h3>ID: {session.conversation_id}</h3>
                </div>
                <div className="item">
                  <h5>{session.analyzed_compounds}</h5>
                  <h3>structures</h3>
                </div>
                <div className="item">
                  <h5>{session.cited_papers}</h5>
                  <h3>sources</h3>
                </div>
                <div className="item">
                  <h5>{session.indexed_chunks}</h5>
                  <h3>chunks</h3>
                </div>
                <div className="item">
                  <h5>{formatUpdatedAt(session.updated_at)}</h5>
                </div>
                <div className="item">
                  <button
                    type="button"
                    className="view"
                    onClick={() => handleResume(session.conversation_id)}
                    disabled={Boolean(resumingId)}
                  >
                    <h3>
                      {resumingId === session.conversation_id
                        ? "Resuming..."
                        : "Resume"}
                    </h3>
                    <PlayIcon size={12} />
                  </button>
                </div>
              </div>
            ))
          ) : (
            <div className="recent-session-empty-state" role="status">
              <div className="recent-session-empty-icon">
                <FolderOpen size={22} />
              </div>
              <span className="recent-session-empty-eyebrow">
                RECENT SESSIONS
              </span>
              <h2>
                {search ? "No matching sessions" : "No sessions yet"}
              </h2>
              <p>
                {search
                  ? "Try a different title or session ID."
                  : "Your past sessions will appear here."
                }
              </p>
            </div>
          )}
        </div>
        {error && error !== conversationSessionsError && (
          <p className="recent-sessions-error" role="alert">
            {error}
          </p>
        )}
      </section>
    </main>
  );
};

export default Home;
