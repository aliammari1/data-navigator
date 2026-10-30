export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface AIModelInfo {
  id: string;
  name: string;
  contextWindow: number;
  isLocal: boolean;
}

export interface GenerateOptions {
  temperature?: number;
  maxTokens?: number;
  stopSequences?: string[];
}

export interface AIProvider {
  getModelInfo(): AIModelInfo;
  generate(messages: ChatMessage[], options?: GenerateOptions): Promise<string>;
  stream?(
    messages: ChatMessage[],
    onChunk: (text: string) => void,
    options?: GenerateOptions,
  ): Promise<string>;
}
