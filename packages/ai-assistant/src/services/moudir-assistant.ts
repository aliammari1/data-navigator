import type { AIProvider, ChatMessage, DataContextProvider } from "../contracts/index.js";
import { buildMoudirSystemPrompt } from "../domain/prompt-builder.js";

export interface MoudirAssistantOptions {
  provider: AIProvider;
  contextProvider?: DataContextProvider;
  personaName?: string;
  customGuidelines?: string[];
}

export class MoudirAssistant {
  private provider: AIProvider;
  private contextProvider?: DataContextProvider;
  private personaName?: string;
  private customGuidelines?: string[];
  private history: ChatMessage[] = [];

  constructor(options: MoudirAssistantOptions) {
    this.provider = options.provider;
    this.contextProvider = options.contextProvider;
    this.personaName = options.personaName;
    this.customGuidelines = options.customGuidelines;
  }

  getMessages(): ChatMessage[] {
    return [...this.history];
  }

  clearHistory(): void {
    this.history = [];
  }

  async ask(userPrompt: string): Promise<string> {
    const trimmed = userPrompt.trim();
    if (!trimmed) return "";

    const tables = this.contextProvider ? await this.contextProvider.getAvailableTables() : [];

    const systemPrompt = buildMoudirSystemPrompt({
      personaName: this.personaName,
      tables,
      extraInstructions: this.customGuidelines,
    });

    const messagesToSend: ChatMessage[] = [
      { role: "system", content: systemPrompt },
      ...this.history,
      { role: "user", content: trimmed },
    ];

    const response = await this.provider.generate(messagesToSend);

    this.history.push({ role: "user", content: trimmed });
    this.history.push({ role: "assistant", content: response });

    return response;
  }
}
