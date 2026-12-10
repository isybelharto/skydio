const paths = {
  overview: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  home: 'm3 11 9-8 9 8M5 10v11h14V10M9 21v-7h6v7',
  portfolio: 'M3 5h18v14H3zM10 9l5 3-5 3z',
  'model-bisnis': 'M5 21V7l7-4 7 4v14M3 21h18M9 10h6M9 14h6M10 21v-3h4v3',
  pricing: 'M3 3h8l10 10-8 8L3 11zM7.5 7.5h.01',
  faq: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2M12 17h.01',
  avatar: 'M3 5h18v14H3zM3 16l5-5 5 5 3-3 5 5M16 9h.01',
  logout: 'M10 4H4v16h6M9 12h12m-4-4 4 4-4 4',
};

export default function AdminIcon({ name }) {
  return <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[name] ?? paths.overview} />
  </svg>;
}
