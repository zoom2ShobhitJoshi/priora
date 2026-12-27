import type {MetadataRoute} from 'next';

/** Lets phones add the website to the home screen as an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Priora',
    short_name: 'Priora',
    description: 'Rank your tasks, and see what is due next.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#effcf5',
    theme_color: '#06291f',
    icons: [
      {src: '/icon-192.png', sizes: '192x192', type: 'image/png'},
      {src: '/icon-512.png', sizes: '512x512', type: 'image/png'},
      // Android can cut a circle out of this one, so the name is smaller.
      {
        src: '/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
