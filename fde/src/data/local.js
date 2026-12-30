// Class transcripts live only on your computer. When they're absent, links to them disappear.
export const hasTranscripts = Object.keys(import.meta.glob('../content/docs/classes/*.md')).length > 0;
const base = import.meta.env.BASE_URL.replace(/\/$/, '');
export const url = (path) => base + path;
