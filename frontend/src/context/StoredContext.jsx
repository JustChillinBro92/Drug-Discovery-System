import { useCallback, useEffect, useMemo, useState } from "react";

import { useAuth } from "./auth";
import { StoreContext } from "./storeContext";
import { authenticatedFetch } from "../lib/api";

const literatureStoragePrefix = "drug-discovery-literature-state";

const readStoredLiteratureState = (userId) => {
  try {
    const storageKey = `${literatureStoragePrefix}:${userId}`;
    return JSON.parse(sessionStorage.getItem(storageKey)) || {};
  } catch {
    return {};
  }
};

const StoreContextProvider = (props) => {
  const url = "https://www.ebi.ac.uk/chembl/api/data/";
  const backendUrl =
    import.meta.env.VITE_BACKEND_URL || "http://127.0.0.1:8000";

  const conversationStoragePrefix = "drug-discovery-conversation-id";
  const { user } = useAuth();
  const userId = user?.id;

  const [token, setToken] = useState("");

  const [conversationIds, setConversationIds] = useState({});
  const [literatureStates, setLiteratureStates] = useState({});

  const conversationId = useMemo(() => {
    if (!userId) return null;

    const storageKey = `${conversationStoragePrefix}:${userId}`;
    return (
      conversationIds[userId] ?? sessionStorage.getItem(storageKey)
    );
  }, [conversationIds, userId]);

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

      setConversationIds((current) => ({
        ...current,
        [userId]:
          typeof nextConversationId === "function"
            ? nextConversationId(current[userId] ?? conversationId)
            : nextConversationId,
      }));
    },
    [conversationId, userId],
  );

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

    const conversationStorageKey = `${conversationStoragePrefix}:${userId}`;
    const response = await authenticatedFetch(`${backendUrl}/sessions`, {
      method: "POST",
    });

    if (!response.ok) {
      throw new Error("Unable to start a conversation.");
    }

    const session = await response.json();
    sessionStorage.setItem(conversationStorageKey, session.conversation_id);
    setConversationId(session.conversation_id);
    return session.conversation_id;
  }, [backendUrl, setConversationId, userId]);

  const ensureConversation = useCallback(async () => {
    if (!userId) {
      throw new Error("Sign in to start a conversation.");
    }

    const storedId = sessionStorage.getItem(
      `${conversationStoragePrefix}:${userId}`,
    );
    if (storedId) {
      setConversationId(storedId);
      return storedId;
    }

    return startNewConversation();
  }, [setConversationId, startNewConversation, userId]);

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
  }, [backendUrl, conversationId, userId]);

  const clearConversation = useCallback(async () => {
    await clearConversationHistory();

    const conversationStorageKey = `${conversationStoragePrefix}:${userId}`;
    sessionStorage.removeItem(conversationStorageKey);
    setConversationId(null);
  }, [clearConversationHistory, setConversationId, userId]);

  useEffect(() => {
    if (!userId) return;

    const literatureStorageKey = `${literatureStoragePrefix}:${userId}`;
    sessionStorage.setItem(
      literatureStorageKey,
      JSON.stringify(literatureState),
    );
  }, [literatureState, userId]);

  const contextValues = {
    url,
    backendUrl,
    token,
    setToken,
    conversationId,
    setConversationId,
    ensureConversation,
    startNewConversation,
    clearConversationHistory,
    clearConversation,
    literatureState,
    updateLiteratureState,
  };

  return (
    <StoreContext.Provider value={contextValues}>
      {props.children}
    </StoreContext.Provider>
  );
};

export default StoreContextProvider;
