import { create } from "zustand";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  timestamp: Date;
}

interface AIState {
  sessionId: string;
  messages: ChatMessage[];
  isTyping: boolean;

  addMessage: (role: "user" | "assistant", content: string) => void;
  setTyping: (typing: boolean) => void;
  clearHistory: () => void;
}

function generateSessionId(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  // Fallback for environments without crypto.randomUUID
  return `session-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export const useAIStore = create<AIState>((set) => ({
  sessionId: generateSessionId(),
  messages: [],
  isTyping: false,

  addMessage: (role, content) =>
    set((state) => ({
      messages: [...state.messages, { role, content, timestamp: new Date() }],
    })),

  setTyping: (isTyping) => set({ isTyping }),

  clearHistory: () =>
    set({ messages: [], sessionId: generateSessionId() }),
}));
