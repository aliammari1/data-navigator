import { describe, expect, it, vi } from "vitest";

// ---------------------------------------------------------------------------
// Mock better-auth/react before the target module is imported.
// vi.mock factories are hoisted before variable declarations, so we cannot
// reference outer variables inside the factory. Use vi.hoisted() to create
// the stubs before the hoist boundary.
// ---------------------------------------------------------------------------

const { mockSignIn, mockSignOut, mockSignUp, mockUseSession, mockCreateAuthClient } = vi.hoisted(
  () => {
    const mockSignIn = vi.fn();
    const mockSignOut = vi.fn();
    const mockSignUp = vi.fn();
    const mockUseSession = vi.fn();
    const mockCreateAuthClient = vi.fn(() => ({
      signIn: mockSignIn,
      signOut: mockSignOut,
      signUp: mockSignUp,
      useSession: mockUseSession,
    }));
    return { mockSignIn, mockSignOut, mockSignUp, mockUseSession, mockCreateAuthClient };
  },
);

vi.mock("better-auth/react", () => ({
  createAuthClient: mockCreateAuthClient,
}));

// ---------------------------------------------------------------------------
// Import the real module under test (mocks are already in place due to hoisting)
// ---------------------------------------------------------------------------
import { authClient, signIn, signOut, signUp, useSession } from "@/platform/auth/auth-client";

// ---------------------------------------------------------------------------
describe("auth-client.ts", () => {
  it("createAuthClient was called during module initialisation (mock records the call)", () => {
    // The module executes createAuthClient() at import time. Because vitest
    // clearMocks resets call-counts *between* tests, we verify via the return
    // value (authClient) rather than call-count.
    expect(mockCreateAuthClient).toBeDefined();
    // The returned object IS the authClient export, proving the call happened.
    expect(authClient).toHaveProperty("signIn", mockSignIn);
  });

  it("exports the authClient object returned by createAuthClient", () => {
    expect(authClient).toBeTruthy();
    expect(authClient).toHaveProperty("signIn");
    expect(authClient).toHaveProperty("signOut");
    expect(authClient).toHaveProperty("signUp");
    expect(authClient).toHaveProperty("useSession");
  });

  it("delegates client actions to createAuthClient handlers", async () => {
    mockSignIn.mockResolvedValueOnce({ data: { user: { id: "test-user" } }, error: null });
    await signIn({ email: "test@example.com", password: "password" });
    expect(mockSignIn).toHaveBeenCalledWith({ email: "test@example.com", password: "password" });

    mockSignOut.mockResolvedValueOnce({ success: true });
    await signOut();
    expect(mockSignOut).toHaveBeenCalled();

    mockSignUp.mockResolvedValueOnce({ data: { user: { id: "test-user" } }, error: null });
    await signUp({ name: "User", email: "test@example.com", password: "password" });
    expect(mockSignUp).toHaveBeenCalledWith({
      name: "User",
      email: "test@example.com",
      password: "password",
    });

    useSession();
    expect(mockUseSession).toHaveBeenCalled();
  });
});
