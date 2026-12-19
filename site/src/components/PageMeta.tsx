import { useEffect } from 'react';

interface PageMetaProps {
  title: string;
  description: string;
}

const upsertMeta = (attr: 'name' | 'property', key: string, content: string) => {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.content = content;
};

/**
 * Updates per-route document title and SEO/Open Graph meta tags without external dependencies.
 */
export const PageMeta: React.FC<PageMetaProps> = ({ title, description }) => {
  useEffect(() => {
    const fullTitle = title.includes('KairoOS') ? title : `${title} — KairoOS`;
    document.title = fullTitle;
    upsertMeta('name', 'description', description);
    upsertMeta('property', 'og:title', fullTitle);
    upsertMeta('property', 'og:description', description);
    upsertMeta('name', 'twitter:title', fullTitle);
    upsertMeta('name', 'twitter:description', description);
  }, [title, description]);

  return null;
};
