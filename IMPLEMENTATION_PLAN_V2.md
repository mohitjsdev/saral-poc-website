# Saral website v2: mobile, light theme, smoother motion, quantum section

Status: **built.** Decisions: dark is the default theme, diagrams draw an illustrative number of dots, and the wallet team confirmed that ML-KEM and ML-DSA work is under way.

Changes from this plan: SLH-DSA is labelled "Standard, for reference", because nobody has confirmed that Saral is evaluating it.
The v1 plan and the claims policy stay in [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md).

## Goals

1. The site works properly on every phone, tablet and laptop.
2. Visitors can choose a light or dark theme for the whole site.
3. `t-of-n` is shown as a picture people understand, not as five boxes of letters.
4. Animation is smoother, especially on phones.
5. The quantum section names the algorithms, and says which ones Saral uses today.

## What is wrong today

Measured on the built site at widths of 320, 414, 768 and 1024 px.

| Problem | Where | Measured |
|---|---|---|
| Diagram text too small to read | Signing, How it works, Security, Your key | At 414 px the smallest text is 5 px; at 320 px it is under 4 px |
| Page is very long on phones | Whole page | 26,361 px at 414 px wide, about 29 screens |
| Comparison table is cut off | Compare | 31 px past the edge at 768 px |
| Cluster labels are cut off | Hero 3D | Up to 136 px past the edge at 1024 px |
| Small tap targets | Network filter buttons | 33 px high; the target is 44 px |
| 3D network looks squashed and overlaps | Hero on phones | Seen in the iPhone XR screenshot; the cause is still to be confirmed (tilt or resize) |
| Stats strip is unclear | Hero | `t` and `n` sit in separate boxes, and phones hide two of the five |
| No light theme possible yet | 16 components and scripts | About 170 lines with fixed colours |

## Phase 1: mobile and responsive

- **Hero:** fix the 3D framing on phones, so circles stay round and the device dot does not overlap a cluster. The network sits centred under the headline.
- **Diagrams:** give Signing, How it works, Security and Your key a phone layout with their own positions. No diagram text below 11 px.
- **Network:** show the three clusters as swipeable cards on phones instead of three long stacked cards.
- **Compare:** use the card layout up to 900 px. On phones the cards slide on their own.
- **FAQ:** list every question. Nothing is hidden behind a button.
- **Touch:** every button and link at least 44 px high. The mobile menu gets the theme switch.

Done when: no cut-off content at 320, 360, 390, 414, 768, 1024 and 1440 px, no diagram text below 11 px, and the 414 px page is at least 30% shorter.

## Phase 2: hero stats, redesigned

Replace the five boxes with three cards that stack on phones:

| Card | Shows |
|---|---|
| **t-of-n** | A row of dots ending in "…". Dots light up one by one, and at `t` a lock opens. Text: "Any t of n nodes must agree. Fewer learn nothing." |
| **F + P + R** | Three coloured slices that join into one ring. Text: "Independent clusters, one network share." |
| **Zero** | A seed phrase being crossed out. Text: "Seed phrases to write down or lose." |

No real node count is shown.

## Phase 3: light and dark theme

- A switch in the nav with three choices: **System, Light, Dark**. The choice is remembered.
- Move all fixed colours into tokens in `src/styles/tokens.css`, with one set for each theme.
- Light theme: soft mint-white background, white cards, dark green text. Cluster colours get darker versions so they stay readable.
- **3D scenes:** the glow effect disappears on a white background, so light mode needs different blending and darker colours, updated live when the theme changes.
- **No flash on load:** the security policy blocks inline scripts, so a small file, `public/theme.js`, sets the theme before the page paints. The policy stays as strict as it is now.

Done when: every section is readable in both themes (text contrast at least 4.5:1) and there is no flash of the wrong theme on reload.

## Phase 4: smoother animation

- Animate only `transform` and `opacity`. Remove blur from the hero intro.
- Turn off most `backdrop-filter` blur on phones. It is expensive to draw on every scroll.
- Use normal touch scrolling on phones and keep Lenis for mouse wheels.
- 3D: lower the resolution automatically when frames drop.
- One set of timings and easings for the whole site.
- Keep the reduced-motion version fully working.

Done when: a performance recording with 4× CPU slowdown shows no long freezes while scrolling, compared with a recording taken before the change.

## Phase 5: quantum section

### What we can honestly say

**Saral cannot be called "fully quantum-proof" today.** DKLS23 produces ECDSA signatures, and a large quantum computer could break ECDSA. MST, Ethereum and BNB Smart Chain accounts use ECDSA, so a website change cannot fix this. A false claim on a wallet site is also a legal and trust risk.

We also write "no known quantum attack", not "nobody can ever break it". No one can prove the second statement for these algorithms.

### New "algorithm shield" table

| Job | Algorithm | Against quantum computers | Label on the site |
|---|---|---|---|
| Splitting key slices | Shamir secret sharing, t-of-n | Below the threshold there is nothing to calculate | **Live today** |
| Key exchange | ML-KEM-768 (FIPS 203), with X25519 | No known practical attack | **Building next** |
| Node identity signatures | ML-DSA-65 (FIPS 204) | No known practical attack | **Building next** |
| Backup signature option | SLH-DSA (FIPS 205), hash-based | No known practical attack | **Being evaluated** (team to confirm) |
| Wallet transactions | ECDSA secp256k1, through DKLS23 | **Can be broken** by a large quantum computer | **Depends on the blockchain** |

FN-DSA (Falcon, FIPS 206) is not listed because the standard is not final.

### Road to quantum-safe transactions

A three-step timeline on the page, without dates:

1. **Now:** key pieces are split and can be rotated.
2. **Next:** post-quantum connections, share envelopes and node identity.
3. **When blockchains support it:** transactions signed with a post-quantum algorithm such as ML-DSA.

Step 3 needs two things outside this website:
- **Blockchain support.** Ethereum has draft proposals for ML-DSA and Falcon checks (EIP-8051, EIP-8052) and for accounts that choose their own signature type (EIP-8141).
- **Threshold signing for ML-DSA.** Quorus and Mithril are research proposals previewed at NIST's 2026 threshold workshop. Neither is a finished standard.

### Sources

- NIST FN-DSA status: https://csrc.nist.gov/presentations/2025/fips-206-fn-dsa-falcon
- Ethereum quantum resistance: https://ethereum.org/roadmap/security/quantum-resistance/
- Ethereum proposal status: https://defillama.com/quantum-readiness/ethereum
- NIST threshold workshop 2026: https://csrc.nist.gov/Events/2026/mpts2026

## Phase 6: final checks

- Build and brand guard pass.
- Screenshots at all seven widths, in both themes.
- Keyboard, reduced-motion and no-WebGL checks.
- Search the built site for real node counts.
- Update README and the social card if the design changed.

## Order

1. Theme tokens (first part of phase 3), because every later change uses them
2. Phase 1, then phase 2
3. Rest of phase 3
4. Phases 4, 5 and 6

Each phase is a separate commit, so any one can be reviewed or undone alone.

## Decisions needed (all answered)

| # | Question | Recommendation |
|---|---|---|
| 1 | Which theme do new visitors see? | Dark, as now, with the switch easy to find |
| 2 | Diagrams still draw the real number of dots per cluster. Change them? | Yes, draw a different, illustrative number everywhere |
| 3 | Is ML-KEM / ML-DSA work really planned by the wallet team? | Confirm before launch; otherwise change the label to "Exploring" |
