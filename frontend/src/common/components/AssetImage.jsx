import { useState } from 'react';

// Decorative thumbnails use alt="" alongside their visible text labels.
export default function AssetImage({ src, alt = '', width = 800, height = 600, className = '', loading = 'lazy', ...props }) {
  const [failed, setFailed] = useState('');
  const fallback = '/assets/brand/image-unavailable.svg';
  const bundled = src?.startsWith('/assets/exercises/') || src?.startsWith('/assets/photos/');
  const requested = bundled && src.endsWith('.webp') && width <= 80 ? src.replace('.webp', '-thumb.webp') : src;
  const source = !requested || failed === requested ? fallback : requested;
  return <img {...props} src={source} alt={alt} width={width} height={height} loading={loading} decoding="async" onError={source === fallback ? undefined : () => setFailed(requested)} className={`rounded-[10px] bg-elevated object-cover ${className}`} />;
}
