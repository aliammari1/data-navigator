export interface ModelDescriptor {
  id: string;
  name: string;
  provider: string;
  contextWindow: number;
  isLocal: boolean;
}

export interface CompletionMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface CompletionOptions {
  temperature?: number;
  maxTokens?: number;
  stopSequences?: string[];
}

export interface StreamChunk {
  text: string;
  done: boolean;
}

export interface IAIEngine {
  complete(messages: CompletionMessage[], options?: CompletionOptions): Promise<string>;
  stream(
    messages: CompletionMessage[],
    onChunk: (chunk: StreamChunk) => void,
    options?: CompletionOptions,
  ): Promise<string>;
}
