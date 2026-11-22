# NARDINO — Project source of truth
Updated: 2026-11-22. This is a living project handoff document, not a substitute for code, tests, legal advice, or deployment verification.

## How to resume in a new chat
Ask the assistant: "Read docs/NARDINO-PROJECT-MEMORY.md from GitHub NARDINOBG/NARDINO main, inspect current code and relevant Supabase schema, and continue the NARDINO project. Update this document after important decisions." Do not assume prior chat memory.

## Infrastructure
- GitHub: NARDINOBG/NARDINO, branch main; website https://nardino-test.netlify.app.
- Production Supabase project: zoivicpwtdfzigchubjq. Do not confuse with staging tpoujqtkcdimbpzncpsp.
- Main web pages: match.html (live game), play.html (lobby), sw.js (PWA).
- Netlify Personal plan, $9/month, 1000 credits/month as reported by owner on 2026-11-22. Production deploys were paused due to credits exhausted. Approx 67 deploys consumed 1005 credits; current deployed commit appeared to be f5fe226, while GitHub main is newer. **GitHub commits do not imply live changes.** Check deployment and credit status before claiming UI fixes are live.
- Avoid frequent auto-deploys during development; batch and test changes. Do not silently spend money or change billing.

## Product vision and confirmed decisions
- Professional international online backgammon platform, starting with a private beta among friends/family in Iran, Australia and elsewhere.
- Prioritize correct traditional Iranian and modern backgammon rules, server-authoritative move validation, timing, reconnect, fairness, stable mobile layout and professional visual polish.
- Eventually: professionally organized tournaments, both manual by owner and automated brackets; social features/chat rooms; news, articles, educational/entertainment content; moderation and admin console.
- Anyone may read public content without registering; registration required to play even friendly Play Now matches, chat, participate in tournaments or other interactive features.
- Account identity design CONFIRMED: immutable system-generated player ID; unique user-chosen username at signup; separately editable display name and avatar. Verified email for friendly play is recommended, but this detail is a proposal, not confirmed. Public player IDs are NOT legal identity verification.
- In-site bug report form requested. Store reports in database with optional game ID, device, timestamp, relevant game state, and admin review; privacy and security controls required. **Not implemented yet.**
- Potential future real-money tournaments and PayPal USD deposits/withdrawals discussed. NOT approved for implementation; subject to legal review, Australian gambling law, player jurisdiction, age/KYC/AML, payment provider authorization and custody of funds. No real-money functionality should be activated until legal and provider approvals. Fees discussed as ideas only, not decided.
- Later promotion via Instagram/YouTube, not priority during beta.

## Existing implementation and recent changes
- Existing Supabase functions: nardino_game_action_v77 core, v78 modern and v88 traditional wrappers. Validate live definitions before changes.
- Chat table nardino_match_chat and nardino_player_countries exist. Chat currently preset phrases/emojis, no keyboard; intended message under/in sender's own colored player header for both participants, 5 seconds, 10 messages per player per game and 5-second cooldown enforced by Supabase trigger. The owner has repeatedly reported UI reactions not appearing, flags and header alignment incorrect. **These issues are NOT verified fixed in production.**
- UI work committed to match.html: symmetrical player cards, flag above avatar, centered match score, chat at right board edge, sticker in sender's player bar, both player cards fully bright with active turn glow. Latest active-turn halo commit 2a1abfc18b15b8ceed47c0b7d246afb1391feac4. Later no changes confirmed. Because Netlify deploys paused, owner saw no changes despite refreshing.
- Automatic forced moves only when genuinely forced; special bar entry choice with both dice playable should remain manual. Forced destination should blink gold four times before automatic moves.
- Timeout/finished match should return both players to lobby; mobile resume/visibility refresh addressed in match.html but requires real testing.
- PWA start_url play.html, manual refresh button in installed app, SW network-first navigations.
- Existing work is not a proof of correctness. Test on two devices and live deployment.

## Work process
1. Read this file plus relevant actual code and production schema.
2. State what is already implemented vs planned vs unverified.
3. Make changes directly in GitHub/Supabase only when user asks; do not promise deployment without verifying it.
4. Add decisions, completed work, pending bugs and exact commit IDs here after material milestones. Do not store personal secrets, financial account details, or private user data.
5. Before major changes, test and avoid breaking existing play. When uncertain, ask one focused question.

## Immediate priorities
1. Restore Netlify deployment within budget and verify deployed commit.
2. Test/fix real mobile header and in-game preset reactions with two accounts.
3. Implement in-site bug reporting with privacy-safe diagnostic metadata.
4. Stabilize gameplay and create test coverage for traditional/modern rules.
5. Plan identity and tournament systems incrementally.
