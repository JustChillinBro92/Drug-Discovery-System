import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useAuth } from "./auth";
import { StoreContext } from "./storeContext";
import { authenticatedFetch } from "../lib/api";

const literatureStoragePrefix = "drug-discovery-literature-state";
const legacyConversationStoragePrefix = "drug-discovery-conversation-id";
const emptyConversationState = {
  analyzed_compounds: [],
  similarity_results: [],
  referenced_paper_ids: [],
  literature_retrievals: {},
  important_context: [],
};

const readStoredLiteratureState = (userId) => {
  try {
    const storageKey = `${literatureStoragePrefix}:${userId}`;
    const storedState = JSON.parse(sessionStorage.getItem(storageKey)) || {};
    return {
      topic: storedState.topic,
      pageSize: storedState.pageSize,
      topK: storedState.topK,
      chatQuery: storedState.chatQuery,
    };
  } catch {
    return {};
  }
};

const StoreContextProvider = (props) => {
  const url = "https://www.ebi.ac.uk/chembl/api/data/";
  const backendUrl =
    import.meta.env.VITE_BACKEND_URL || "http://127.0.0.1:8000";

  const { user } = useAuth();
  const userId = user?.id;

  const [token, setToken] = useState("");

  const [activeConversation, setActiveConversationState] = useState(null);
  const [conversationSessions, setConversationSessions] = useState([]);
  const [conversationSessionsLoading, setConversationSessionsLoading] =
    useState(false);
  const [conversationSessionsError, setConversationSessionsError] =
    useState("");
  const [conversationSessionsOwnerId, setConversationSessionsOwnerId] =
    useState(null);
  const conversationActivationVersion = useRef(0);
  const [conversationStateSnapshot, setConversationStateSnapshot] = useState(null);
  const [conversationStateErrorSnapshot, setConversationStateErrorSnapshot] = useState(null);
  const conversationStateRequestId = useRef(0);
  const compoundSectionCache = useRef(new Map());
  const compoundSectionRequests = useRef(new Map());
  const compoundSectionGeneration = useRef(0);

  const [literatureStates, setLiteratureStates] = useState({});

  const conversationId =
    activeConversation && activeConversation.userId === userId
      ? activeConversation.conversationId
      : null;

  const literatureState = useMemo(() => {
    if (!userId) return {};
    if (Object.prototype.hasOwnProperty.call(literatureStates, userId)) {
      return literatureStates[userId];
    }

    return readStoredLiteratureState(userId);
  }, [literatureStates, userId]);

  const setConversationId = useCallback(
    (nextConversationId) => {
      if (!userId) {
        throw new Error("Sign in to update this conversation.");
      }

      setActiveConversationState((current) => ({
        userId,
        conversationId:
          typeof nextConversationId === "function"
            ? nextConversationId(
                current?.userId === userId
                  ? current.conversationId
                  : null,
              )
            : nextConversationId,
      }));
    },
    [userId],
  );

  const setActiveConversation = useCallback(
    (nextConversationId) => {
      if (!userId) {
        throw new Error("Sign in to update this conversation.");
      }

      conversationActivationVersion.current += 1;
      setConversationId(nextConversationId);
    },
    [setConversationId, userId],
  );

  const refreshConversationSessions = useCallback(async () => {
    if (!userId) return [];

    setConversationSessionsOwnerId(userId);
    setConversationSessionsLoading(true);
    setConversationSessionsError("");
    try {
      const response = await authenticatedFetch(`${backendUrl}/sessions`, {
        cache: "no-store",
      });
      let payload;
      try {
        payload = await response.json();
      } catch {
        throw new Error("The backend returned invalid session history.");
      }
      if (!response.ok) {
        throw new Error(payload?.detail || "Unable to load session history.");
      }
      if (
        !Array.isArray(payload) ||
        payload.some(
          (session) =>
            !session ||
            typeof session.conversation_id !== "string" ||
            typeof session.title !== "string",
        )
      ) {
        throw new Error("The backend returned invalid session history.");
      }
      setConversationSessions(payload);
      return payload;
    } catch (error) {
      const message =
        error instanceof TypeError ? "Cannot reach the backend." : error.message;
      setConversationSessionsError(message);
      throw new Error(message, { cause: error });
    } finally {
      setConversationSessionsLoading(false);
    }
  }, [backendUrl, userId]);

  const updateLiteratureState = useCallback(
    (updater) => {
      if (!userId) {
        throw new Error("Sign in to update literature state.");
      }

      setLiteratureStates((current) => {
        const currentState = Object.prototype.hasOwnProperty.call(
          current,
          userId,
        )
          ? current[userId]
          : readStoredLiteratureState(userId);
        const nextState =
          typeof updater === "function"
            ? updater(currentState)
            : { ...currentState, ...updater };

        return {
          ...current,
          [userId]: nextState,
        };
      });
    },
    [userId],
  );

  const startNewConversation = useCallback(async () => {
    if (!userId) {
      throw new Error("Sign in to start a conversation.");
    }

    const response = await authenticatedFetch(`${backendUrl}/sessions`, {
      method: "POST",
    });

    if (!response.ok) {
      throw new Error("Unable to start a conversation.");
    }

    let session;
    try {
      session = await response.json();
    } catch {
      throw new Error("The backend returned an invalid session.");
    }
    if (!session || typeof session.conversation_id !== "string") {
      throw new Error("The backend returned an invalid session.");
    }
    setActiveConversation(session.conversation_id);
    return session.conversation_id;
  }, [backendUrl, setActiveConversation, userId]);

  const ensureConversation = useCallback(async () => {
    if (!userId) {
      throw new Error("Sign in to start a conversation.");
    }

    const sessions = await refreshConversationSessions();
    if (
      conversationId &&
      sessions.some((session) => session.conversation_id === conversationId)
    ) {
      return conversationId;
    }

    if (sessions.length > 0) {
      return setActiveConversation(sessions[0].conversation_id);
    }

    return startNewConversation();
  }, [
    conversationId,
    refreshConversationSessions,
    startNewConversation,
    userId,
    setActiveConversation,
  ]);

  const loadConversationState = useCallback(async (requestedConversationId) => {
    if (!requestedConversationId) {
      setConversationStateSnapshot(null);
      setConversationStateErrorSnapshot(null);
      return null;
    }

    const requestId = ++conversationStateRequestId.current;
    setConversationStateErrorSnapshot(null);

    try {
      const response = await authenticatedFetch(`${backendUrl}/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversation_id: requestedConversationId,
          mode: "view_conversation_state",
          query: "",
        }),
      });

      let payload;
      try {
        payload = await response.json();
      } catch {
        throw new Error("The backend returned an invalid session state.");
      }

      if (!response.ok) {
        if (
          response.status === 404 &&
          requestId === conversationStateRequestId.current
        ) {
          setConversationStateSnapshot((current) =>
            current?.conversationId === requestedConversationId ? null : current,
          );
          setConversationSessions((current) =>
            current.filter(
              (session) =>
                session.conversation_id !== requestedConversationId,
            ),
          );
          setActiveConversation(null);
        }
        throw new Error(payload.detail || "Unable to load session state.");
      }

      const state = payload?.result?.data?.state;
      if (!state) {
        throw new Error("The backend returned no conversation state.");
      }

      if (requestId === conversationStateRequestId.current) {
        setConversationStateSnapshot({
          conversationId: requestedConversationId,
          state,
        });
        setConversationStateErrorSnapshot(null);
      }

      return state;
    } catch (error) {
      if (requestId === conversationStateRequestId.current) {
        setConversationStateErrorSnapshot({
          conversationId: requestedConversationId,
          message:
            error instanceof TypeError
              ? "Cannot reach the backend."
              : error.message,
        });
      }
      return null;
    }
  }, [backendUrl]);

  const refreshConversationState = useCallback(
    (requestedConversationId = conversationId) =>
      loadConversationState(requestedConversationId),
    [conversationId, loadConversationState],
  );

  const resumeConversation = useCallback(
    async (requestedConversationId) => {
      if (!userId) {
        throw new Error("Sign in to resume a conversation.");
      }

      const response = await authenticatedFetch(
        `${backendUrl}/sessions/${encodeURIComponent(requestedConversationId)}/resume`,
        { method: "POST" },
      );
      let payload;
      try {
        payload = await response.json();
      } catch {
        throw new Error("The backend returned an invalid session.");
      }
      if (!response.ok) {
        throw new Error(payload?.detail || "Unable to resume this session.");
      }
      if (payload?.conversation_id !== requestedConversationId) {
        throw new Error("The backend resumed a different session.");
      }

      setActiveConversation(requestedConversationId);
      const state = await loadConversationState(requestedConversationId);
      if (!state) {
        throw new Error("Unable to load the resumed session.");
      }
      return requestedConversationId;
    },
    [
      backendUrl,
      loadConversationState,
      setActiveConversation,
      userId,
    ],
  );

  useEffect(() => {
    let cancelled = false;
    const activationVersion = conversationActivationVersion.current;

    if (!userId) return undefined;
    sessionStorage.removeItem(
      `${legacyConversationStoragePrefix}:${userId}`,
    );

    const loadLatestSession = async () => {
      try {
        const sessions = await refreshConversationSessions();
        if (
          cancelled ||
          activationVersion !== conversationActivationVersion.current
        ) {
          return;
        }

        const latestSession = sessions[0];
        setActiveConversation(latestSession?.conversation_id ?? null);
      } catch {
        return;
      }
    };

    void loadLatestSession();
    return () => {
      cancelled = true;
    };
  }, [
    refreshConversationSessions,
    setActiveConversation,
    userId,
  ]);

  const fetchCompoundSection = useCallback(
    async ({ chemblId, section, search = "", limit = 50, offset = 0 }) => {
      const summaryFields = {
        proteins: "protein_count",
        side_effects: "side_effect_count",
        diseases: "treatable_disease_count",
      };
      if (!summaryFields[section]) {
        throw new Error("Unsupported compound section.");
      }
      if (!conversationId) {
        throw new Error("Start a conversation before loading compound data.");
      }

      const normalizedSearch = search.trim();
      const cacheKey = [
        conversationId,
        chemblId,
        section,
        normalizedSearch.toLowerCase(),
        limit,
        offset,
      ].join(":");
      if (compoundSectionCache.current.has(cacheKey)) {
        return compoundSectionCache.current.get(cacheKey);
      }
      if (compoundSectionRequests.current.has(cacheKey)) {
        return compoundSectionRequests.current.get(cacheKey);
      }

      const params = new URLSearchParams({
        search: normalizedSearch,
        limit: String(limit),
        offset: String(offset),
      });
      const requestGeneration = compoundSectionGeneration.current;
      const request = (async () => {
        const response = await authenticatedFetch(
          `${backendUrl}/c/${encodeURIComponent(conversationId)}/compounds/${encodeURIComponent(chemblId)}/${section}?${params}`,
        );
        let payload;
        try {
          payload = await response.json();
        } catch {
          throw new Error("The backend returned invalid compound section data.");
        }
        if (!response.ok) {
          throw new Error(payload.detail || "Unable to load compound data.");
        }
        if (
          !Array.isArray(payload.items) ||
          !Number.isInteger(payload.total) ||
          !Number.isInteger(payload.total_count)
        ) {
          throw new Error("The backend returned invalid compound section data.");
        }
        if (requestGeneration !== compoundSectionGeneration.current) {
          throw new Error("Conversation changed while loading compound data.");
        }

        compoundSectionCache.current.set(cacheKey, payload);
        if (compoundSectionCache.current.size > 100) {
          const oldestKey = compoundSectionCache.current.keys().next().value;
          compoundSectionCache.current.delete(oldestKey);
        }
        setConversationStateSnapshot((current) => {
          if (current?.conversationId !== conversationId) return current;
          const analyzedCompounds = current.state.analyzed_compounds ?? [];
          const nextCompounds = analyzedCompounds.map((entity) =>
            entity.compound_details.compound.chembl_id === chemblId
              ? {
                  ...entity,
                  summary: {
                    ...entity.summary,
                    [summaryFields[section]]: payload.total_count,
                  },
                }
              : entity,
          );
          return {
            ...current,
            state: {
              ...current.state,
              analyzed_compounds: nextCompounds,
            },
          };
        });
        return payload;
      })();

      compoundSectionRequests.current.set(cacheKey, request);
      try {
        return await request;
      } finally {
        if (compoundSectionRequests.current.get(cacheKey) === request) {
          compoundSectionRequests.current.delete(cacheKey);
        }
      }
    },
    [backendUrl, conversationId],
  );

  useEffect(() => {
    if (!conversationId) return undefined;
    const timer = window.setTimeout(
      () => void refreshConversationState(),
      0,
    );
    return () => window.clearTimeout(timer);
  }, [conversationId, refreshConversationState]);

  const clearConversationHistory = useCallback(async () => {
    if (!userId) {
      throw new Error("Sign in to clear this conversation.");
    }

    if (!conversationId) return;

    const response = await authenticatedFetch(
      `${backendUrl}/c/${conversationId}/clear`,
      {
        method: "POST",
      },
    );
    if (!response.ok) {
      throw new Error("Unable to clear this conversation.");
    }

    conversationStateRequestId.current += 1;
    compoundSectionGeneration.current += 1;
    compoundSectionCache.current.clear();
    compoundSectionRequests.current.clear();
    setConversationStateSnapshot({
      conversationId,
      state: emptyConversationState,
    });
    setConversationStateErrorSnapshot(null);
  }, [backendUrl, conversationId, userId]);

  const clearConversation = useCallback(async () => {
    await clearConversationHistory();

    setActiveConversation(null);
  }, [clearConversationHistory, setActiveConversation]);

  useEffect(() => {
    if (!userId) return;

    const literatureStorageKey = `${literatureStoragePrefix}:${userId}`;
    sessionStorage.setItem(
      literatureStorageKey,
      JSON.stringify({
        topic: literatureState.topic,
        pageSize: literatureState.pageSize,
        topK: literatureState.topK,
        chatQuery: literatureState.chatQuery,
      }),
    );
  }, [literatureState, userId]);

  const conversationState =
    conversationStateSnapshot?.conversationId === conversationId
      ? conversationStateSnapshot.state
      : null;
  const conversationStateError =
    conversationStateErrorSnapshot?.conversationId === conversationId
      ? conversationStateErrorSnapshot.message
      : "";

  const contextValues = {
    url,
    backendUrl,
    token,
    setToken,
    conversationId,
    setConversationId,
    ensureConversation,
    conversationState,
    conversationStateError,
    refreshConversationState,
    fetchCompoundSection,
    startNewConversation,
    clearConversationHistory,
    clearConversation,
    literatureState,
    updateLiteratureState,
    conversationSessions:
      conversationSessionsOwnerId === userId ? conversationSessions : [],
    conversationSessionsLoading:
      conversationSessionsOwnerId === userId
        ? conversationSessionsLoading
        : Boolean(userId),
    conversationSessionsError:
      conversationSessionsOwnerId === userId ? conversationSessionsError : "",
    refreshConversationSessions,
    resumeConversation,
  };

  return (
    <StoreContext.Provider value={contextValues}>
      {props.children}
    </StoreContext.Provider>
  );
};

export default StoreContextProvider;
