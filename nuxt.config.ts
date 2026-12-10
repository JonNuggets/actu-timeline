export default defineNuxtConfig({
  compatibilityDate: '2026-01-01',
  ssr: false, // SPA : l'API serveur (Nitro) reste en place, le front est rendu côté navigateur
  devtools: { enabled: false },
  css: ['~/assets/css/main.css'],
  typescript: { strict: true },
  app: {
    head: {
      htmlAttrs: { lang: 'fr' },
      title: 'Actualités Timeline',
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
        { name: 'description', content: 'L’actualité gabonaise classée dans le temps : archives par année et mois, frise par jour, filtres par média.' },
      ],
      link: [
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' },
        { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,800&family=Instrument+Sans:wght@400;500;600&display=swap' },
      ],
      // Appliqué avant le rendu pour éviter un flash de thème
      script: [{ innerHTML: 'try{var t=localStorage.getItem("theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}', tagPosition: 'head' }],
    },
  },
})
