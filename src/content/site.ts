/** Global site settings. URLs come from env vars (see .env.example). */
export const SITE = {
  name: 'Saral',
  url: import.meta.env.PUBLIC_SITE_URL || 'https://saral.example',
  walletUrl: import.meta.env.PUBLIC_WALLET_URL || 'https://wallet.saral.example',
  title: 'Saral: your crypto key is never in one place',
  description:
    'Saral is a multi-chain, non-custodial wallet that splits your key between your device and independent clusters of nodes. No seed phrase, no single point of failure, and keys that rotate without changing your address.',
  themeColor: '#030806',
};

export const NAV_LINKS = [
  { href: '#security', label: 'Security' },
  { href: '#quantum', label: 'Quantum' },
  { href: '#chains', label: 'Multi-chain' },
  { href: '#network', label: 'Network' },
  { href: '#how', label: 'How it works' },
  { href: '#faq', label: 'FAQ' },
];
