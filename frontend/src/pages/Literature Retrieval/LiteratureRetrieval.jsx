import { useContext, useEffect, useState } from "react";
import {
  Brackets,
  CheckSquare,
  Circle,
  Filter,
  Search,
  X,
  ListOrdered,
  ArrowDownCircle,
  Sparkles,
  Brain,
  ScrollText,
  BookOpenText,
  Cpu,
  SendHorizontal,
  BadgeCheck,
  MessageSquare,
  CircleFadingPlus,
  Trash2,
} from "lucide-react";

import { StoreContext } from "../../context/storeContext";
import { authenticatedFetch } from "../../lib/api";
import AnswerContent from "./AnswerContent";

import "./LiteratureRetrieval.css";

const LiteratureRetrieval = () => {
  const {
    backendUrl,
    ensureConversation,
    startNewConversation,
    clearConversationHistory,
    refreshConversationState,
    conversationState,
    literatureState,
    updateLiteratureState,
  } = useContext(StoreContext);
  const messages = conversationState?.literature_messages ?? [];
  const [topic, setTopic] = useState(literatureState.topic || "");
  const [pageSize, setPageSize] = useState(literatureState.pageSize || 100);
  const [topK, setTopK] = useState(literatureState.topK || 5);
  const [chatQuery, setChatQuery] = useState(literatureState.chatQuery || "");
  const [isFetching, setIsFetching] = useState(false);
  const [isInquiring, setIsInquiring] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [isStartingSession, setIsStartingSession] = useState(false);
  const [error, setError] = useState("");

  const [papersAdded, setPapersAdded] = useState(
    literatureState.papersAdded || 0,
  );
  const [chunksAdded, setChunksAdded] = useState(
    literatureState.chunksAdded || 0,
  );
  const [globalActivePapers, setGlobalActivePapers] = useState(
    literatureState.globalActivePapers || 0,
  );
  const [globalActiveChunks, setGlobalActiveChunks] = useState(
    literatureState.globalActiveChunks || 0,
  );
  const [duplicates, setDuplicates] = useState(literatureState.duplicates || 0);
  const [retrievedTopic, setRetrievedTopic] = useState(
    literatureState.retrievedTopic || "",
  );
  const [pendingMessage, setPendingMessage] = useState(null);
  const [typingMessage, setTypingMessage] = useState(null);

  const handleFetch = async (event) => {
    event.preventDefault();

    const trimmedTopic = topic.trim();
    if (!trimmedTopic || isFetching) return;

    setError("");
    setIsFetching(true);

    try {
      const conversationId = await ensureConversation();
      const response = await authenticatedFetch(`${backendUrl}/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversation_id: conversationId,
          mode: "literature_acquisition",
          query: trimmedTopic,
          page_size: Number(pageSize) || 100,
        }),
      });

      if (!response.ok) {
        throw new Error("Unable to retrieve and index literature.");
      }

      const analysis = await response.json();
      const result = analysis.result || {};
      const state = await refreshConversationState(conversationId);
      if (!state) {
        throw new Error(
          "Literature was retrieved, but session history did not reload.",
        );
      }

      setRetrievedTopic(trimmedTopic);
      setPapersAdded(result.papers_added || 0);
      setChunksAdded(result.chunks_added || 0);
      setGlobalActivePapers(result.global_active_papers || 0);
      setGlobalActiveChunks(result.global_active_chunks || 0);
      setDuplicates(result.duplicate_papers || 0);
      setTypingMessage(null);
    } catch (fetchError) {
      setError(
        fetchError instanceof TypeError
          ? "Cannot reach the backend!"
          : fetchError.message,
      );
    } finally {
      setIsFetching(false);
    }
  };

  const handleInquire = async () => {
    const trimmedQuery = chatQuery.trim();
    if (!trimmedQuery || isInquiring) return;

    setError("");
    setIsInquiring(true);
    setTypingMessage(null);
    setChatQuery("");
    setPendingMessage({ role: "user", text: trimmedQuery });

    try {
      const conversationId = await ensureConversation();
      const response = await authenticatedFetch(`${backendUrl}/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversation_id: conversationId,
          mode: "literature_conversation",
          query: trimmedQuery,
        }),
      });

      if (!response.ok) {
        throw new Error("Unable to answer the literature question.");
      }

      const result = await response.json();
      const state = await refreshConversationState(conversationId);
      if (!state) {
        throw new Error(
          "The response was saved, but session history did not reload.",
        );
      }
      const conversationResult = result.result || {};
      setTypingMessage({
        role: "assistant",
        text: conversationResult.answer || "No response was returned!",
        sources: Array.isArray(conversationResult.sources)
          ? conversationResult.sources
          : [],
      });
    } catch (chatError) {
      setError(
        chatError instanceof TypeError
          ? "Cannot reach the backend!"
          : chatError.message,
      );
    } finally {
      setPendingMessage(null);
      setIsInquiring(false);
    }
  };

  const handleClearChat = async () => {
    if (isClearing || isInquiring || isFetching || isStartingSession) return;

    setError("");
    setIsClearing(true);
    try {
      await clearConversationHistory();
      setPendingMessage(null);
      setTypingMessage(null);
      setChatQuery("");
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
    if (isStartingSession || isInquiring || isFetching || isClearing) return;

    setError("");
    setIsStartingSession(true);
    try {
      await startNewConversation();
      setPendingMessage(null);
      setTypingMessage(null);
      setChatQuery("");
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

  useEffect(() => {
    let isMounted = true;

    const fetchCollectionStats = async () => {
      try {
        const response = await authenticatedFetch(
          `${backendUrl}/literature/stats`,
        );
        if (!response.ok) {
          throw new Error("Unable to load active paper count!");
        }

        const stats = await response.json();
        if (isMounted) {
          setGlobalActivePapers(stats.global_active_papers);
          setGlobalActiveChunks(stats.global_active_chunks);
        }
      } catch (statsError) {
        if (isMounted) {
          setError(
            statsError instanceof TypeError
              ? "Unable to reach backend!"
              : statsError.message,
          );
        }
      }
    };

    fetchCollectionStats();
    return () => {
      isMounted = false;
    };
  }, [backendUrl]); 

  useEffect(() => {
    updateLiteratureState({
      topic,
      pageSize,
      topK,
      chatQuery,
      papersAdded,
      chunksAdded,
      globalActivePapers,
      globalActiveChunks,
      duplicates,
      retrievedTopic,
    });
  }, [
    topic,
    pageSize,
    topK,
    chatQuery,
    papersAdded,
    chunksAdded,
    globalActivePapers,
    globalActiveChunks,
    duplicates,
    retrievedTopic,
    updateLiteratureState,
  ]);

  const visibleMessages = pendingMessage
    ? [...messages, pendingMessage]
    : messages;

  return (
    <main className="compound-analysis literature-analysis">
      <header className="compound-card literature-card">
        <div className="compound-header">
          <div>
            <div className="route">
              <span>KNOWLEDGE DISCOVERY</span>
              <span>/</span>
              <strong>LITERATURE RETRIEVAL</strong>
            </div>
            <h1>Literature Acquisition Engine</h1>
            <p>
              Retrieve literature, compute semantic chunk embeddings, and
              inspect citation-grounded evidence. Connected to Europe PMC.
            </p>
          </div>

          <div className="engine-ready">
            <ScrollText size={17} />
            <span>Engine Ready</span>
          </div>
        </div>

        <form className="analysis-form literature-form" onSubmit={handleFetch}>
          <div className="compound-input literature-input">
            <Search size={18} />
            <input
              type="text"
              value={topic}
              onChange={(event) => setTopic(event.target.value)}
              placeholder="Aspirin platelet aggregation and COX-1 inhibition"
            />
            <button
              type="button"
              className="clear-input"
              onClick={() => setTopic("")}
            >
              <X size={17} />
            </button>
          </div>

          <div className="max-papers-box" aria-label="Maximum papers selector">
            <ListOrdered size={16} />
            <div className="max-papers-meta">
              <span className="meta-label">MAX PAPERS</span>
              <input
                className="meta-value"
                type="number"
                min="1"
                placeholder="100"
                value={pageSize}
                onChange={(event) => setPageSize(event.target.value)}
              />
            </div>
          </div>

          <button
            type="submit"
            className="run-analysis fetch-button"
            disabled={isFetching || !topic.trim()}
          >
            <ArrowDownCircle size={17} />
            <span>{isFetching ? "Fetching..." : "Fetch Papers"}</span>
          </button>
        </form>

        {/* <div className="quick-samples literature-presets">
          <span className="quick-samples-label">Query Presets:</span>
          {queryPresets.map((preset) => (
            <button key={preset} type="button" className="sample">
              {preset}
            </button>
          ))}
        </div> */}

        <div className="analyzed-compounds literature-pipeline">
          <div className="literature-pipeline-row">
            <span className="pipeline-label">
              <Circle size={8} fill="currentColor" /> PIPELINE:
            </span>
            <span className="pipeline-metric">
              <BookOpenText size={14} /> {globalActivePapers} Active Papers
            </span>
            <span className="pipeline-metric">
              <CheckSquare size={14} /> {papersAdded} Newly Added
            </span>
            <span className="pipeline-metric">
              <Filter size={14} /> {duplicates} Duplicates Filtered
            </span>
            <span className="pipeline-metric pipeline-chunks">
              <Brackets size={14} /> {globalActiveChunks} Active Chunks
            </span>
          </div>
        </div>

        <div className="vector-row literature-vector-row">
          <span className="vector-item">
            <Cpu size={13} style={{ color: "#0649db" }} /> Qdrant HNSW-Dense
          </span>
          <span className="vector-separator">•</span>
          <span className="vector-item">Metric : Cosine</span>
          <span className="vector-separator">•</span>
          <label className="vector-item k-value">
            Top k papers :
            <input
              type="number"
              min="1"
              value={topK}
              onChange={(event) => setTopK(event.target.value)}
            />
          </label>
        </div>
      </header>

      <section className="aggregation-card">
        <div className="aggregation-header">
          <div className="topic">
            <ScrollText className="assistant-brain-icon" size={30} />
            <h2>{retrievedTopic || "No Literature Retrieved"}</h2>
          </div>
          <div className="grounded">
            <BadgeCheck size={17} style={{ color: "#047857" }} />
            <span>
              {retrievedTopic ? "GROUNDED & INDEXED" : "AWAITING RETRIEVAL"}
            </span>
          </div>
        </div>
      </section>

      <section className="chatbox-card">
        <div className="chatbox-header">
          <div className="chatbox-header-left">
            <Brain className="assistant-brain-icon" size={30} />
            <div>
              <div className="assistant-title-row">
                <h3>Literature Assistant</h3>
              </div>
              <p className="assistant-subtitle">
                {(globalActivePapers > 0 && globalActiveChunks > 0) 
                  ? `Live cross-examination over ${globalActivePapers} indexed studies (${globalActiveChunks} chunks)`
                  : "Fetch literature to begin evidence-grounded inquiry"}
              </p>
            </div>
          </div>
          <div className="chatbox-header-right">
            <button
              type="button"
              className="new-session-button"
              onClick={handleNewSession}
              disabled={
                isInquiring || isFetching || isClearing || isStartingSession
              }
            >
              <CircleFadingPlus size={15} />
              {isStartingSession ? "Starting..." : "New session"}
            </button>
            <button
              type="button"
              className="clear-chat-button"
              onClick={handleClearChat}
              disabled={
                isInquiring || isFetching || isClearing || isStartingSession
              }
            >
              <Trash2 size={15} />
              {isClearing ? "Clearing..." : "Clear Session"}
            </button>
          </div>
        </div>

        <div className="chatbox-body">
          {visibleMessages.length === 0 ? (
            <>
              <div className="assistant-sparkle-icon">
                <Sparkles size={15} className="sparkle" />
              </div>
              <div className="chatbox-output">
                <p>
                  {retrievedTopic
                    ? `Literature retrieval is complete for "${retrievedTopic}". Ask a question to synthesize the indexed evidence.`
                    : "Enter a topic above to fetch literature or ask questions."}
                </p>
              </div>
            </>
          ) : (
            <div className="literature-message-list">
              {visibleMessages.map((message, index) => (
                <div
                  className={`literature-message ${message.role}`}
                  key={`${message.role}-${index}`}
                >
                  {message.role === "assistant" && (
                    <div className="assistant-sparkle-icon">
                      <Sparkles size={15} className="sparkle" />
                    </div>
                  )}
                  {message.role === "assistant" ? (
                    <AnswerContent
                      text={message.text}
                      sources={message.sources}
                      messageId={index}
                      animate={
                        index === visibleMessages.length - 1 &&
                        message.role === "assistant" &&
                        message.text === typingMessage?.text
                      }
                    />
                  ) : (
                    <div className="chatbox-output">
                      <span className="literature-message-label">YOU</span>
                      <p>{message.text}</p>
                    </div>
                  )}
                </div>
              ))}
              {isInquiring && (
                <div
                  className="literature-message assistant"
                  key="typing-indicator"
                >
                  <div className="assistant-sparkle-icon">
                    <Sparkles size={15} className="sparkle" />
                  </div>
                  <div className="chatbox-output">
                    <span className="literature-message-label">
                      RESEARCH ASSISTANT
                    </span>
                    <p className="literature-typing-indicator">
                      Analyzing your request...
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* <div className="chatbox-footer">
          <Lightbulb size={15} />
          <strong>SUGGESTED INQUIRIES:</strong>
          <button type="button">Summarize off-target effects &amp; gastric toxicity</button>
          <button type="button">Compare COX-1 vs COX-2 selectivity profile</button>
          <button type="button">Extract clinical low-dose regimens</button>
        </div> */}

        <div className="questionBox">
          <MessageSquare size={19} />
          <input
            type="text"
            value={chatQuery}
            onChange={(event) => setChatQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                handleInquire();
              }
            }}
            placeholder="Ask a question about the retrieved literature"
            aria-label="Ask a question about the retrieved literature"
            disabled={isInquiring}
          />
          <button
            type="button"
            onClick={handleInquire}
            disabled={!chatQuery.trim() || isInquiring}
          >
            {isInquiring ? "INQUIRING" : "INQUIRE"}
            <SendHorizontal size={15} />
          </button>
        </div>
        {error && <div className="literature-chat-error">{error}</div>}
      </section>
    </main>
  );
};
export default LiteratureRetrieval;
