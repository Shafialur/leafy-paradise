import { useState } from 'react';
import { Leaf } from 'lucide-react';
import { sized, srcSet } from '../lib/image';

/**
 * A catalogue photo that fills its box. The box keeps its shape and a soft
 * tint while the photo loads, the photo fades in when it is ready, and a leaf
 * stands in if it cannot be loaded.
 */
export default function PlantImage({
  src,
  alt,
  widths = [320, 480, 640],
  sizes = '(min-width: 64rem) 25vw, 50vw',
  priority = false,
  className = '',
  imgClassName = '',
  style,
}) {
  // Tracked per photo, so swapping the src starts from a clean state.
  const [loadedSrc, setLoadedSrc] = useState(null);
  const [failedSrc, setFailedSrc] = useState(null);
  const show = src && failedSrc !== src;
  const loaded = loadedSrc === src;

  return (
    <div className={`relative overflow-hidden bg-paper-2 ${className}`}>
      {show ? (
        <img
          key={src}
          // A photo already in the browser cache is complete before React attaches onLoad.
          ref={(img) => {
            if (img && img.complete && img.naturalWidth > 0) setLoadedSrc(src);
          }}
          src={sized(src, widths[widths.length - 1])}
          srcSet={srcSet(src, widths)}
          sizes={sizes}
          alt={alt}
          width="640"
          height="800"
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : undefined}
          decoding="async"
          onLoad={() => setLoadedSrc(src)}
          onError={() => setFailedSrc(src)}
          style={style}
          className={`absolute inset-0 size-full object-cover transition-opacity duration-300 ease-out ${loaded ? 'opacity-100' : 'opacity-0'} ${imgClassName}`}
        />
      ) : (
        <span className="absolute inset-0 grid place-items-center text-muted">
          <Leaf size={32} aria-hidden="true" />
          <span className="visually-hidden">{alt}</span>
        </span>
      )}
    </div>
  );
}
