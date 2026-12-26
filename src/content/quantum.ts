/**
 * Quantum section copy.
 * Claims policy: never say "quantum-proof". See IMPLEMENTATION_PLAN.md §3.
 * TEAM TO CONFIRM the timeline for the "next" items before launch.
 */
export const ALGORITHMS = [
  {
    name: 'Shamir t-of-n',
    job: 'Splits each key slice between nodes',
    quantum: 'Below the threshold there is nothing to calculate, however powerful the computer.',
    status: 'Live today',
    tone: 'ok',
  },
  {
    name: 'ML-KEM-768 + X25519',
    job: 'Agrees encryption keys · NIST FIPS 203',
    quantum: 'No known quantum attack that works in practice.',
    status: 'Building next',
    tone: 'info',
  },
  {
    name: 'ML-DSA',
    job: 'Signatures for node identity · NIST FIPS 204',
    quantum: 'No known quantum attack that works in practice.',
    status: 'Building next',
    tone: 'info',
  },
  {
    name: 'SLH-DSA',
    job: 'Signatures built only on hashes · NIST FIPS 205',
    quantum: 'No known quantum attack that works in practice. A conservative alternative to ML-DSA.',
    status: 'Standard, for reference',
    tone: 'info',
  },
  {
    name: 'ECDSA secp256k1',
    job: 'Wallet transactions, signed with DKLS23',
    quantum: 'A large enough quantum computer could break it, in every wallet that uses ECDSA and not just Saral.',
    status: 'Depends on the chain',
    tone: 'warn',
  },
];

/** Road to quantum-safe transactions. No dates: nobody controls the chains' timelines. */
export const ROADMAP = [
  { when: 'Now', title: 'Split and rotate', body: 'Key pieces are split t-of-n and can be replaced at any time, without a new address.', tone: 'ok' },
  { when: 'Next', title: 'Post-quantum network', body: 'ML-KEM protects connections and share envelopes. ML-DSA proves each node’s identity.', tone: 'info' },
  { when: 'When blockchains support it', title: 'Post-quantum transactions', body: 'Transactions signed with a post-quantum algorithm such as ML-DSA. This also needs threshold signing for it to mature.', tone: 'warn' },
];

export const QUANTUM_COLUMNS = [
  {
    id: 'today',
    status: 'Quantum-safe today',
    tone: 'ok',
    items: [
      {
        title: 'Threshold secret sharing',
        body: 'Each cluster splits its slice with Shamir’s scheme (t-of-n). Below the threshold every possible secret is equally likely, so a quantum computer has nothing to calculate.',
      },
      {
        title: 'No whole key to harvest',
        body: 'There is no seed phrase, key file or server holding your complete key, because it is never assembled. Nothing complete can be stolen now and cracked later.',
      },
      {
        title: 'Shares that expire',
        body: 'Resharing (RSS) and node rotation (PSS) replace shares over time. Old shares don’t combine with new ones, so an attacker must capture enough shares from the same round.',
      },
    ],
  },
  {
    id: 'next',
    status: 'Building next',
    tone: 'info',
    items: [
      {
        title: 'Hybrid post-quantum TLS',
        body: 'X25519 + ML-KEM-768 (NIST FIPS 203) key exchange on every connection between the wallet and the nodes.',
      },
      {
        title: 'Post-quantum share envelopes',
        body: 'ML-KEM wrapping for shares in transit and at rest, so traffic recorded today stays sealed.',
      },
      {
        title: 'Post-quantum node identity',
        body: 'ML-DSA (NIST FIPS 204) signatures for node attestations and registry updates.',
      },
      {
        title: 'Upgrades by rotation',
        body: 'Saral can reshare without changing your address, so a new encryption scheme arrives as a key rotation, not a migration.',
      },
    ],
  },
  {
    id: 'chain',
    status: 'Depends on the blockchain',
    tone: 'warn',
    items: [
      {
        title: 'On-chain signatures',
        body: 'The chains Saral works with verify secp256k1 ECDSA signatures. A large enough quantum computer could one day break ECDSA, for every wallet on those chains and not just Saral.',
      },
      {
        title: 'Ready to move',
        body: 'When they adopt post-quantum accounts, Saral is designed to rotate you onto them without seed phrases or manual key exports.',
      },
    ],
  },
];
