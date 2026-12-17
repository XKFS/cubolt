import type { BlockDefinition } from './types';

export const MEDIA_BLOCKS: BlockDefinition[] = [
  {
    id: 'image',
    label: 'Image',
    category: 'Media',
    icon: 'image',
    html: `
<figure class="image">
  <img
    class="image-file"
    src="https://placehold.co/1200x675/f1f5f9/334155?text=Image"
    alt="Describe the image"
    width="1200"
    height="675"
  >
</figure>`,
    css: `
.image {
  margin: 0;
  padding: 20px 24px;
}

.image-file {
  width: 100%;
  border-radius: var(--radius);
}`,
  },
  {
    id: 'figure',
    label: 'Image + caption',
    category: 'Media',
    icon: 'figure',
    html: `
<figure class="figure">
  <img
    class="figure-image"
    src="https://placehold.co/1200x700/e2e8f0/334155?text=Figure"
    alt="Describe the image"
    width="1200"
    height="700"
  >
  <figcaption class="figure-caption">
    A caption can explain the image, credit the photographer, or both.
  </figcaption>
</figure>`,
    css: `
.figure {
  margin: 0;
  padding: 20px 24px;
}

.figure-image {
  width: 100%;
  border-radius: 12px;
}

.figure-caption {
  margin-top: 10px;
  color: var(--muted);
  font-size: 13.5px;
}`,
  },
  {
    id: 'gallery-3',
    label: 'Gallery',
    category: 'Media',
    icon: 'gallery',
    html: `
<div class="gallery-3">
  <img
    class="gallery-3-item"
    src="https://placehold.co/600x600/eef2ff/3730a3?text=01"
    alt="Gallery image one"
    width="600"
    height="600"
  >
  <img
    class="gallery-3-item"
    src="https://placehold.co/600x600/dcfce7/166534?text=02"
    alt="Gallery image two"
    width="600"
    height="600"
  >
  <img
    class="gallery-3-item"
    src="https://placehold.co/600x600/fef3c7/92400e?text=03"
    alt="Gallery image three"
    width="600"
    height="600"
  >
</div>`,
    css: `
.gallery-3 {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  padding: 20px 24px;
}

.gallery-3-item {
  width: 100%;
  aspect-ratio: 1;
  border-radius: 12px;
  object-fit: cover;
}

@media (max-width: 680px) {
  .gallery-3 {
    grid-template-columns: minmax(0, 1fr);
    padding: 16px 20px;
  }
}`,
  },
  {
    id: 'video',
    label: 'Video',
    category: 'Media',
    icon: 'video',
    html: `
<div class="video">
  <div class="video-frame">
    <iframe
      class="video-embed"
      src="https://www.youtube.com/embed/aqz-KE-bpKQ"
      title="Video player"
      loading="lazy"
      allowfullscreen
    ></iframe>
  </div>
  <p class="video-caption">Replace the embed URL with your own video.</p>
</div>`,
    css: `
.video {
  padding: 20px 24px;
}

.video-frame {
  position: relative;
  width: 100%;
  padding-top: 56.25%;
  overflow: hidden;
  border-radius: 12px;
  background: #0f172a;
}

.video-embed {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  border: 0;
}

.video-caption {
  margin: 10px 0 0;
  color: var(--muted);
  font-size: 13.5px;
}`,
  },
];
