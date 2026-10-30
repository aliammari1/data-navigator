"use client";

import { Button } from "@dn/ui";
import React, { useState } from "react";
import type { AIProvider, DataContextProvider } from "../contracts/index.js";
import { MoudirAssistant } from "../services/moudir-assistant.js";

export interface MoudirChatPanelProps {
  provider: AIProvider;
  contextProvider?: DataContextProvider;
  className?: string;
  title?: string;
}

export function MoudirChatPanel({
  provider,
  contextProvider,
  className = "",
  title = "Moudir AI Co-Pilot",
}: MoudirChatPanelProps) {
  const [assistant] = useState(() => new MoudirAssistant({ provider, contextProvider }));
  const [messages, setMessages] = useState(assistant.getMessages());
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;

    const userText = input;
    setInput("");
    setIsLoading(true);

    try {
      await assistant.ask(userText);
      setMessages(assistant.getMessages());
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      className={`flex flex-col h-full rounded-lg border border-border bg-card text-card-foreground shadow-sm ${className}`}
      data-testid="moudir-chat-panel"
    >
      <header className="flex items-center justify-between border-b border-border p-3">
        <h3 className="text-sm font-semibold tracking-tight">{title}</h3>
        <span className="text-[10px] text-muted-foreground">
          Model: {provider.getModelInfo().name}
        </span>
      </header>

      <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center text-xs text-muted-foreground">
            <p>Ask Moudir anything about your schema, formulas, or datasets.</p>
          </div>
        ) : (
          messages.map((m, idx) => (
            <div
              key={idx}
              className={`flex flex-col max-w-[85%] rounded-lg p-3 text-xs ${
                m.role === "user"
                  ? "self-end bg-primary text-primary-foreground"
                  : "self-start bg-muted text-foreground border border-border"
              }`}
            >
              <span className="font-semibold text-[10px] opacity-75 mb-1">
                {m.role === "user" ? "You" : "Moudir"}
              </span>
              <p className="whitespace-pre-wrap">{m.content}</p>
            </div>
          ))
        )}
        {isLoading && (
          <div className="self-start rounded-lg bg-muted p-2 text-xs text-muted-foreground animate-pulse">
            Thinking...
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit} className="border-t border-border p-3 flex gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask a question..."
          data-testid="moudir-input"
          className="flex-1 rounded-md border border-input bg-background px-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground"
          disabled={isLoading}
        />
        <Button
          type="submit"
          size="sm"
          disabled={!input.trim() || isLoading}
          data-testid="moudir-send-btn"
        >
          Send
        </Button>
      </form>
    </div>
  );
}
