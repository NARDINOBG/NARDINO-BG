# Nardino Quick Play structural preview

The Board Preview starts with Play With AI, Quick Play, Invite Friend, and Tournaments. AI and Tournaments retain their existing paths. Invite Friend opens the existing private-only scheduling form; its complete redesigned flow is separate. Quick Play starts a search over the board rather than opening the public room lobby. A server-confirmed pairing reveals the opponent for three seconds then opens the existing match page.

Quick Play is one game, no doubling, FIFO within the same rules. A single SQL transaction reserves both players. Cancel and match are serialized; a confirmed match wins if it was committed first. This branch is unshipped; apply the additive migration to a test database and run server/two-session validation before exposing Quick Play to players. The current live site is unchanged. No account or database dump is included.
