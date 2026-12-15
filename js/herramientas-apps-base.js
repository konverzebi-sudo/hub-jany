// Lista de apps de Herramientas (la misma que muestra el Jefe de Herramientas). Se copia tal cual para que el Productor
// pueda guardar apps en la misma lista. Si cambian las apps en Herramientas, cambiarlas también aquí.
(function (g) {
const DEFAULTS = [
  { titulo: '💬 Apps para atender y vender', apps: [
    { nombre: 'WhatsApp Business', logo: 'whatsapp-business', color: '#25D366', desc: 'Para atender clientes, mandar catálogo y respuestas rápidas.', links: [
      ['App Store', 'https://apps.apple.com/us/app/whatsapp-business/id1386412985'],
      ['Play Store', 'https://play.google.com/store/apps/details?id=com.whatsapp.w4b'] ] },
    { nombre: 'Facebook', logo: 'facebook', color: '#1877F2', desc: 'Para publicar en tu página y responder mensajes y comentarios.', links: [
      ['App Store', 'https://apps.apple.com/us/app/facebook/id284882215'],
      ['Play Store', 'https://play.google.com/store/apps/details?id=com.facebook.katana'] ] },
    { nombre: 'Instagram', logo: 'instagram', color: '#D6249F', desc: 'Para subir historias, reels y publicaciones, y ver tus mensajes.', links: [
      ['App Store', 'https://apps.apple.com/us/app/instagram/id389801252'],
      ['Play Store', 'https://play.google.com/store/apps/details?id=com.instagram.android'] ] },
    { nombre: 'Anuncios de Facebook', logo: 'meta-ads', color: '#0A66FF', desc: 'Administrador de anuncios (Meta Ads): revisa y ajusta tus campañas.', links: [
      ['App Store', 'https://apps.apple.com/us/app/meta-ads-manager/id964397083'],
      ['Play Store', 'https://play.google.com/store/apps/details?id=com.facebook.adsmanager'] ] },
    { nombre: 'TikTok', logo: 'tiktok', color: '#161823', desc: 'Para publicar tus videos cortos y llegar a audiencia nueva.', links: [
      ['App Store', 'https://apps.apple.com/us/app/tiktok/id835599320'],
      ['Play Store', 'https://play.google.com/store/apps/details?id=com.zhiliaoapp.musically'] ] },
  ] },
  { titulo: '📱 Apps para editar', apps: [
    { nombre: 'CapCut', logo: 'capcut', glifo: true, color: '#2B2B2F', desc: 'Edita tus videos cortos con cortes, subtítulos y música.', links: [
      ['App Store', 'https://apps.apple.com/us/app/capcut-photo-video-editor/id1500855883'],
      ['Play Store', 'https://play.google.com/store/apps/details?id=com.lemon.lvoverseas'],
      ['Web', 'https://www.capcut.com/'] ] },
    { nombre: 'Edits (Instagram)', logo: 'edits', color: '#8B3DFF', desc: 'El editor de video de Instagram para tus reels.', links: [
      ['App Store', 'https://apps.apple.com/us/app/edits-an-instagram-app/id6738967378'],
      ['Play Store', 'https://play.google.com/store/apps/details?id=com.instagram.basel'] ] },
    { nombre: 'Canva', logo: 'canva', color: '#00A6C2', desc: 'Diseña posts, historias y portadas con plantillas.', links: [
      ['App Store', 'https://apps.apple.com/us/app/canva-ai-photo-video-editor/id897446215'],
      ['Play Store', 'https://play.google.com/store/apps/details?id=com.canva.editor'],
      ['Web', 'https://www.canva.com/'] ] },
  ] },
  { titulo: '✨ Apps para editar con IA', apps: [
    { nombre: 'Gemini', logo: 'gemini', glifo: true, color: '#4F7BF0', desc: 'Asistente de IA de Google para ideas, textos e imágenes.', links: [
      ['App Store', 'https://apps.apple.com/us/app/google-gemini/id6477489729'],
      ['Play Store', 'https://play.google.com/store/apps/details?id=com.google.android.apps.bard'],
      ['Web', 'https://gemini.google.com/'] ] },
    { nombre: 'ChatGPT', logo: 'chatgpt', glifo: true, color: '#10A37F', desc: 'Asistente de IA para escribir guiones, copys e ideas.', links: [
      ['App Store', 'https://apps.apple.com/us/app/chatgpt/id6448311069'],
      ['Play Store', 'https://play.google.com/store/apps/details?id=com.openai.chatgpt'],
      ['Web', 'https://chatgpt.com/'] ] },
    { nombre: 'ElevenLabs', logo: 'elevenlabs', glifo: true, color: '#1C1C1E', desc: 'Para generar audio.', links: [
      ['Web', 'https://join.elevenlabs.io/es'] ] },
    { nombre: 'Higgsfield', logo: 'higgsfield', color: '#C0F800', desc: 'Producción de video pro con IA.', links: [
      ['Web', 'https://higgsfield.ai/'] ] },
  ] },
];
  g.HerramientasAppsBase = DEFAULTS;
})(typeof window !== "undefined" ? window : globalThis);
