// 2MaKe.ai on social media. Write the address between the quotes to make it a link. 'soon' = shown greyed out, not a link yet.
// An empty one is not shown.
const SOCIAL = {
  youtube: 'https://www.youtube.com/@2MaKe-ai',
  facebook: 'soon',
  instagram: '',
  linkedin: 'soon',
  snapchat: 'soon',
  tiktok: 'soon',
  x: 'soon',
};
(() => {
  const T = (t, s = 15, w = 800) => `<text x="12" y="16.6" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-weight="${w}" font-size="${s}" fill="#fff">${t}</text>`;
  const ICON = {
    youtube: ['YouTube', '<rect x="1.5" y="4.5" width="21" height="15" rx="4.5" fill="#FF0000"/><path d="M10 8.6v6.8l5.8-3.4z" fill="#fff"/>'],
    facebook: ['Facebook', '<circle cx="12" cy="12" r="10.5" fill="#1877F2"/>' + T('f', 17)],
    instagram: ['Instagram', '<defs><linearGradient id="soig" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#FEDA75"/><stop offset=".45" stop-color="#D62976"/><stop offset="1" stop-color="#4F5BD5"/></linearGradient></defs><rect x="2" y="2" width="20" height="20" rx="6" fill="url(#soig)"/><rect x="6" y="6" width="12" height="12" rx="4" fill="none" stroke="#fff" stroke-width="1.8"/><circle cx="12" cy="12" r="2.8" fill="none" stroke="#fff" stroke-width="1.8"/><circle cx="16.4" cy="7.6" r="1" fill="#fff"/>'],
    linkedin: ['LinkedIn', '<rect x="2" y="2" width="20" height="20" rx="4" fill="#0A66C2"/>' + T('in', 12)],
    snapchat: ['Snapchat', '<rect x="2" y="2" width="20" height="20" rx="6" fill="#FFFC00"/><path d="M12 5.8c-2.3 0-3.6 1.7-3.6 3.6v1.6l-1.3.4.9.8c-.4 1.1-1.3 1.9-2.2 2.2.5.6 1.4.6 1.9.9l.3 1c.9-.1 1.7.1 2.4.6.6.4 1 .7 1.6.7s1-.3 1.6-.7c.7-.5 1.5-.7 2.4-.6l.3-1c.5-.3 1.4-.3 1.9-.9-.9-.3-1.8-1.1-2.2-2.2l.9-.8-1.3-.4V9.4c0-1.9-1.3-3.6-3.6-3.6z" fill="#fff" stroke="#111" stroke-width=".9" stroke-linejoin="round"/>'],
    tiktok: ['TikTok', '<circle cx="12" cy="12" r="10.5" fill="#111"/>' + T('♪', 14, 700)],
    x: ['X', '<circle cx="12" cy="12" r="10.5" fill="#111"/>' + T('X', 12)],
  };
  const svg = (k) => `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">${ICON[k][1]}</svg>`;
  const links = Object.entries(SOCIAL).filter(([k, u]) => u && ICON[k]).map(([k, u]) => (u === 'soon'
    ? `<span class="so off" title="${ICON[k][0]}: coming soon" aria-label="${ICON[k][0]}: coming soon">${svg(k)}</span>`
    : `<a class="so" href="${u}" target="_blank" rel="noopener" title="2MaKe.ai on ${ICON[k][0]}" aria-label="2MaKe.ai on ${ICON[k][0]}">${svg(k)}</a>`)).join('');
  document.querySelectorAll('.social').forEach((el) => { el.innerHTML = links; el.hidden = !links; });
})();
