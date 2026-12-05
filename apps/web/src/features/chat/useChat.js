import { useState, useEffect, useCallback } from "react";
import api from "../../lib/api";

export function useChat(projectId) {
  const [sessions, setSessions] = useState([]);
  const [queries, setQueries] = useState([]);
  const [sessionId, setSessionId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState(null);

  const loadHistory = useCallback(async () => {
    if (!projectId) return;
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const res = await api.get(`/projects/${projectId}/chat`);
      const fetched = (res.data.sessions || []).map((s) => ({
        ...s,
        queries: (s.queries || []).map((q) => ({
          ...q,
          timestamp: new Date(q.timestamp),
        })),
      }));
      setSessions(fetched);
      if (fetched.length > 0) {
        setSessionId(fetched[0].id);
        setQueries(fetched[0].queries);
      } else {
        setSessionId(null);
        setQueries([]);
      }
    } catch (err) {
      setHistoryError(err.response?.data?.error || "Failed to load conversation history");
    } finally {
      setHistoryLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  function selectSession(id) {
    const found = sessions.find((s) => s.id === id);
    if (!found) return;
    setSessionId(found.id);
    setQueries(found.queries);
  }

  function startNewChat() {
    setSessionId(null);
    setQueries([]);
  }

  async function sendMessage(question) {
    setLoading(true);
    const timestamp = new Date();

    try {
      const res = await api.post(`/projects/${projectId}/chat`, {
        question,
        sessionId: sessionId ?? undefined,
      });

      const newEntry = {
        messageId: res.data.messageId || null,
        question,
        answer: res.data.answer,
        citedChunkIds: res.data.citedChunkIds || [],
        citations: res.data.citations || [],
        feedbackHelpful: null,
        feedbackNote: null,
        timestamp,
        isError: false,
      };

      const nextSessionId = res.data.sessionId;
      setSessionId(nextSessionId);
      setQueries((prev) => [...prev, newEntry]);
      setSessions((prev) => {
        const exists = prev.some((s) => s.id === nextSessionId);
        if (exists) {
          return prev.map((s) =>
            s.id === nextSessionId ? { ...s, queries: [...s.queries, newEntry] } : s
          );
        }
        return [
          {
            id: nextSessionId,
            createdAt: timestamp.toISOString(),
            title: question,
            queries: [newEntry],
          },
          ...prev,
        ];
      });
    } catch (err) {
      setQueries((prev) => [
        ...prev,
        {
          messageId: null,
          question,
          answer: err.response?.data?.error || "Sorry, something went wrong answering that.",
          citedChunkIds: [],
          citations: [],
          feedbackHelpful: null,
          feedbackNote: null,
          timestamp,
          isError: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  async function submitFeedback(messageId, { helpful, note }) {
    if (!messageId) return;
    const res = await api.post(`/chat/messages/${messageId}/feedback`, { helpful, note });
    const updateEntry = (q) =>
      q.messageId === messageId
        ? {
            ...q,
            feedbackHelpful: res.data.feedbackHelpful,
            feedbackNote: res.data.feedbackNote,
          }
        : q;

    setQueries((prev) => prev.map(updateEntry));
    setSessions((prev) =>
      prev.map((s) => ({ ...s, queries: s.queries.map(updateEntry) }))
    );
  }

  return {
    sessions,
    sessionId,
    queries,
    sendMessage,
    loading,
    historyLoading,
    historyError,
    reloadHistory: loadHistory,
    selectSession,
    startNewChat,
    submitFeedback,
  };
}
