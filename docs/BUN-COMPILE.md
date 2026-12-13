# Bun apps: the compiled server

TanStack-on-Bun projects run in production as one executable made by `bun build --compile --bytecode`
(since 2026-12-12, Backlog #105). New projects get it from the template. **Existing Bun apps** (Musivo,
Cinetta, Top Facts and the rest) adopt it one pull request per app, with their own before and after
numbers: the steps, the pieces to copy and what to check are in the projects' copy of the note,
[`template/stack-bun/docs/BUN-COMPILE.md`](../template/stack-bun/docs/BUN-COMPILE.md).
