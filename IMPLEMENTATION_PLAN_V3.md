# Saral website v3: security first, colourful light theme

Status: **in progress** on branch `mohit-v3`. Earlier plans: [v1 and claims policy](IMPLEMENTATION_PLAN.md), [v2](IMPLEMENTATION_PLAN_V2.md).

## Goals

1. Security is the main message of the page.
2. The site says "multi-chain" and shows no chain names or logos.
3. The light theme is as strong as the dark one: more colour, more depth.
4. The 3D network stays as it was in v2 (owner's decision, 26 December 2026).
5. Phones and PCs each get an interface made for them.

## What the site says

| Topic | We say | We do not say | Why |
|---|---|---|---|
| Security | "Fewer than t shares reveal nothing, to a hacker or to a quantum computer" | "Nobody can break Saral" | The first is proven mathematics. The second is untrue for any wallet: if someone gets both of a user's locks, the funds are at risk |
| Quantum | Shamir t-of-n is **live**. ML-KEM-768 and ML-DSA are **building next** | "Saral uses quantum algorithms today" | On 26 December 2026 no branch of the wallet or node code contains ML-KEM or ML-DSA |
| Chains | "Multi-chain", "EVM-compatible" | Any chain name, or "all chains" | The wallet cannot use chains that are not EVM-compatible |
| Login key | Every cluster takes part in deriving it | "The Foundation cluster derives it" | Owner's decision, 26 December 2026. See open questions |

## Phase 1: content

- **New section order:** hero, why, security, quantum, multi-chain, network, your key, how it works, signing, rotation, compare, FAQ. Security moves from tenth place to third.
- **Hero:** the second button becomes "Try to break it" and opens the attack simulator.
- **Quantum:** opens with "Below t, there is nothing to break", then lists every algorithm with its status.
- **Multi-chain:** one address, the same protection on every chain, add your own EVM-compatible chain in Settings.
- **Login key:** the text, the key cards and the step 1 diagram show every cluster checking the login.
- Remove chain names from the footer, FAQ, quantum section and signing demo.

## Phase 2: light theme

- **Two versions of each cluster colour.** Bright for dots, rings, 3D and gradients. Darker, mixed from the same colour, for text. Today one dark colour does both jobs, which is why the theme looks dull.
- **Background:** soft mint, sky, lilac and apricot, with a different tint for each section.
- **Headlines:** a green, blue, violet and orange gradient, without the brown it has today.
- **Cards:** white with soft coloured shadows.
- **Two deep-colour blocks,** the quantum statement and the final call to action, so the page has contrast.
- The dark theme keeps its look and gets the same section tints and gradient.

Done when: all text reaches 4.5:1 contrast (large headlines 3:1) in both themes.

## Phase 3: 3D and motion

- **Hero and network:** the v2 scene, unchanged. A 3D key in pieces was tried and removed at the owner's request.
- **Multi-chain:** unnamed coins orbit one wallet. It uses CSS only, so phones do not load a third 3D scene.
- No new libraries.

Done when: the page scrolls at least as smoothly as v2 on a simulated phone with 4× CPU slowdown.

## Phase 4: one interface for phones, another for PCs

| Part | Phone | PC |
|---|---|---|
| Navigation | Bottom bar with five buttons; the menu slides up as a sheet | Top bar that highlights the current section |
| Hero | Centred text, full-width buttons, 3D below | Text on the left, 3D on the right that follows the mouse |
| Cards | One at a time, sliding on their own | Grid; cards tilt and light up under the mouse |
| Multi-chain | Orbit above centred text | Text on the left, orbit on the right |
| Attack simulator | Swipe through the attacks | List on the left, result on the right |

## Phase 5: checks before pushing

- Build, type check and brand guard pass.
- No cut-off content from 320 to 2560 px, in both themes.
- Buttons and links on phones are at least 44 px high.
- Works with reduced motion, and without 3D support.
- No chain names or real node counts in the built site.

Push to `mohit-v3` only. `staging` and `main` stay as they are until the owner approves.

## Open questions

1. **Login key.** The wallet README says that only the Foundation cluster derives it today. The site will say that every cluster does. The wallet must match before launch.
2. **Post-quantum status.** Change "Building next" to "Live" only when the code ships.
3. **Real URLs** for the site and the wallet are still placeholders.
