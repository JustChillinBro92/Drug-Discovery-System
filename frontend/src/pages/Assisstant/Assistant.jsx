import { useContext, useEffect, useRef, useState } from "react";
import {
  Bot,
  CircleAlert,
  CircleFadingPlus,
  Plus,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";

import { StoreContext } from "../../context/storeContext";
import { useAuth } from "../../context/auth";
import { authenticatedFetch } from "../../lib/api";

import "./Assistant.css";

const Assistant = () => {
  const {
    backendUrl,
    ensureConversation,
    startNewConversation,
    clearConversationHistory,
    refreshConversationState,
  } = useContext(StoreContext);
  const { user } = useAuth();
  const assistantActiveKey = `drug-discovery-assistant-active:${user.id}`;
  const assistantMessagesKey = `drug-discovery-assistant-messages:${user.id}`;
  const [assistantActive, setAssistantActive] = useState(
    () => sessionStorage.getItem(assistantActiveKey) === "true",
  );
  const [messages, setMessages] = useState(() => {
    if (sessionStorage.getItem(assistantActiveKey) !== "true") {
      return [];
    }

    try {
      return JSON.parse(sessionStorage.getItem(assistantMessagesKey)) || [];
    } catch {
      return [];
    }
  });
  const [query, setQuery] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [isStartingSession, setIsStartingSession] = useState(false);
  const [error, setError] = useState("");
  const messagesRef = useRef(null);

  const hasMessages = assistantActive && messages.length > 0;

  useEffect(() => {
    if (messages.length > 0) {
      sessionStorage.setItem(assistantMessagesKey, JSON.stringify(messages));
    }
  }, [assistantMessagesKey, messages]);

  useEffect(() => {
    sessionStorage.setItem(assistantActiveKey, String(assistantActive));
  }, [assistantActive, assistantActiveKey]);

  useEffect(() => {
    if (messagesRef.current) {
      messagesRef.current.scrollTop = messagesRef.current.scrollHeight;
    }
  }, [messages, isSending]);

  const handleSend = async () => {
    const trimmedQuery = query.trim();
    if (!trimmedQuery || isSending || isClearing || isStartingSession) return;

    setError("");
    setIsSending(true);

    let activeConversationId;

    try {
      activeConversationId = await ensureConversation();
    } catch (sessionError) {
      setError(
        sessionError instanceof TypeError
          ? "Cannot reach the backend!"
          : sessionError.message,
      );
      setIsSending(false);
      return;
    }

    setQuery("");
    setAssistantActive(true);
    setMessages((currentMessages) => [
      ...currentMessages,
      { role: "user", text: trimmedQuery },
    ]);

    try {
      const response = await authenticatedFetch(
        `${backendUrl}/c/${activeConversationId}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ query: trimmedQuery }),
        },
      );

      if (!response.ok) {
        throw new Error("The assistant could not process that request.");
      }

      const result = await response.json();
      await refreshConversationState();
      setMessages((currentMessages) => [
        ...currentMessages,
        {
          role: "assistant",
          text: result.message || "No response was returned.",
        },
      ]);
    } catch (requestError) {
      setError(
        requestError instanceof TypeError
          ? "Cannot reach the backend!"
          : requestError.message,
      );
    } finally {
      setIsSending(false);
    }
  };

  const handleKeyDown = (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      handleSend();
    }
  };

  const handleClearChat = async () => {
    if (isSending || isClearing || isStartingSession) return;

    setError("");
    setIsClearing(true);
    try {
      await clearConversationHistory();
      setMessages([]);
      setQuery("");
      setAssistantActive(false);
      sessionStorage.removeItem(assistantActiveKey);
      sessionStorage.removeItem(assistantMessagesKey);
    } catch (clearError) {
      setError(
        clearError instanceof TypeError
          ? "Cannot reach the backend!"
          : clearError.message,
      );
    } finally {
      setIsClearing(false);
    }
  };

  const handleNewSession = async () => {
    if (isSending || isClearing || isStartingSession) return;

    setError("");
    setIsStartingSession(true);
    try {
      await startNewConversation();
      setMessages([]);
      setQuery("");
      setAssistantActive(false);
      sessionStorage.removeItem(assistantActiveKey);
      sessionStorage.removeItem(assistantMessagesKey);
    } catch (sessionError) {
      setError(
        sessionError instanceof TypeError
          ? "Cannot reach the backend!"
          : sessionError.message,
      );
    } finally {
      setIsStartingSession(false);
    }
  };

  return (
    <main
      className={`assistant-analysis compound-analysis ${hasMessages ? "chat-active" : ""}`}
    >
      <header className="compound-card assistant-card">
        <div className="compound-header">
          <div>
            <div className="route">
              <span>MAIN CONSOLE</span>
              <span>/</span>
              <strong>AI ASSISTANT</strong>
            </div>
            <h1>Research Assistant</h1>
            <p>
              Ask questions and explore evidence across your research session.
            </p>
          </div>

          <div className="assistant-session-actions">
            <button
              type="button"
              className="assistant-new-session"
              onClick={handleNewSession}
              disabled={isSending || isClearing || isStartingSession}
            >
              <CircleFadingPlus size={17} />
              {isStartingSession ? "Starting..." : "New Session"}
            </button>
            <button
              type="button"
              className="assistant-clear-chat"
              onClick={handleClearChat}
              disabled={isSending || isClearing || isStartingSession}
            >
              <Trash2 size={15} />
              {isClearing ? "Clearing..." : "Clear Session"}
            </button>
          </div>
        </div>
      </header>

      <section className="assistant-workspace compound-card">
        {!hasMessages ? (
          <div className="assistant-empty-state">
            <div className="empty-state-content">
              <div className="assistant-mark">
                <Bot size={28} />
              </div>
              <p className="eyebrow">DRUG DISCOVERY AI</p>
              <h2>How can I assist your research?</h2>
              <p className="empty-description">
                Ask about compounds, biomedical literature, targets, potential
                side effects or treatable diseases.
              </p>
            </div>
          </div>
        ) : (
          <div className="assistant-messages" ref={messagesRef}>
            <div className="message-list">
              {messages.map((message, index) => (
                <article
                  className={`assistant-message ${message.role}`}
                  key={`${message.role}-${index}`}
                >
                  {message.role === "assistant" && (
                    <div className="message-icon">
                      <Sparkles size={16} />
                    </div>
                  )}
                  <div className="message-content">
                    <span className="message-label">
                      {message.role === "user" ? "YOU" : "RESEARCH ASSISTANT"}
                    </span>
                    <p>{message.text}</p>
                  </div>
                </article>
              ))}
              {isSending && (
                <article className="assistant-message assistant">
                  <div className="message-icon">
                    <Sparkles size={16} />
                  </div>
                  <div className="message-content">
                    <span className="message-label">RESEARCH ASSISTANT</span>
                    <p className="typing-indicator">
                      Analyzing your request...
                    </p>
                  </div>
                </article>
              )}
            </div>
          </div>
        )}

        <div className="assistant-composer">
          {error && (
            <div className="assistant-error" role="alert">
              <CircleAlert size={16} />
              <span>{error}</span>
            </div>
          )}
          <div className="composer-box">
            <button
              type="button"
              className="composer-add"
              aria-label="Add context"
            >
              <Plus size={18} />
            </button>
            <textarea
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask a research question..."
              rows={1}
              disabled={isSending || isClearing || isStartingSession}
              aria-label="Research question"
            />
            <button
              type="button"
              className="send-button"
              onClick={handleSend}
              disabled={
                !query.trim() || isSending || isClearing || isStartingSession
              }
              aria-label="Send message"
            >
              <Send size={17} />
            </button>
          </div>
          <p className="composer-note">
            AI-generated results should be verified against original sources.
          </p>
        </div>
      </section>
    </main>
  );
};

export default Assistant;
