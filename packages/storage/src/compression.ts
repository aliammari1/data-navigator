/**
 * F21 — Compression Streams API
 * Native gzip compress/decompress for IndexedDB cache entries.
 * Chrome 80+, Firefox 113+, Safari 16.4+, Node 18+ — zero dependencies.
 */

interface TextEncoderLike {
  encode(input?: string): Uint8Array;
}

interface TextDecoderLike {
  decode(input?: ArrayBuffer | ArrayBufferView): string;
}

interface StreamWriterLike {
  write(chunk: Uint8Array | ArrayBuffer): Promise<void>;
  close(): Promise<void>;
}

interface TransformStreamLike {
  readable: unknown;
  writable: {
    getWriter(): StreamWriterLike;
  };
}

interface ResponseLike {
  arrayBuffer(): Promise<ArrayBuffer>;
  text(): Promise<string>;
}

interface WebCompressionGlobals {
  TextEncoder: new () => TextEncoderLike;
  TextDecoder: new () => TextDecoderLike;
  CompressionStream?: new (format: "gzip") => TransformStreamLike;
  DecompressionStream?: new (format: "gzip") => TransformStreamLike;
  Response?: new (body: unknown) => ResponseLike;
}

function getWebGlobals(): WebCompressionGlobals {
  return globalThis as unknown as WebCompressionGlobals;
}

/**
 * Compress a JSON-serializable value to a gzipped ArrayBuffer (falling back to
 * uncompressed UTF-8 JSON bytes when CompressionStream or Response is unavailable).
 */
export async function compress(data: unknown): Promise<ArrayBuffer> {
  const globals = getWebGlobals();
  const json = JSON.stringify(data);
  const bytes = new globals.TextEncoder().encode(json);

  if (typeof globals.CompressionStream === "undefined" || typeof globals.Response === "undefined") {
    // Fallback: store uncompressed (older browsers)
    return bytes.buffer as ArrayBuffer;
  }

  const cs = new globals.CompressionStream("gzip");
  const writer = cs.writable.getWriter();
  await writer.write(bytes);
  await writer.close();
  return new globals.Response(cs.readable).arrayBuffer();
}

/**
 * Decompress a gzipped ArrayBuffer produced by `compress` (falling back to
 * raw UTF-8 JSON decoding for legacy uncompressed entries or older runtimes).
 */
export async function decompress(buf: ArrayBuffer): Promise<unknown> {
  const globals = getWebGlobals();

  if (
    typeof globals.DecompressionStream === "undefined" ||
    typeof globals.Response === "undefined"
  ) {
    // Fallback: treat as uncompressed JSON
    return JSON.parse(new globals.TextDecoder().decode(buf));
  }

  try {
    const ds = new globals.DecompressionStream("gzip");
    const writer = ds.writable.getWriter();
    await writer.write(buf);
    await writer.close();
    const text = await new globals.Response(ds.readable).text();
    return JSON.parse(text);
  } catch {
    // Not gzipped (legacy entry) — try raw JSON decode
    return JSON.parse(new globals.TextDecoder().decode(buf));
  }
}
