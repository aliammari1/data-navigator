---
"@dn/data-navigator": patch
---

Make owner signup atomic, validate sign-up and login input in the main process, roll back half-started sessions, end other sessions on password change, and seed a new dev worktree's account from the primary checkout so it no longer asks to sign up again.
