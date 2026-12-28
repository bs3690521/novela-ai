# Novela

Asistente de IA en español con Google Gemini y Anthropic Claude.

## Publicar gratis en Render

1. Crea una API key gratuita en [Google AI Studio](https://aistudio.google.com/app/apikey).
2. Pulsa **Deploy to Render** y conecta tu cuenta de GitHub.
3. En Render, completa `GEMINI_API_KEY` con la clave de AI Studio y crea el servicio con el plan **Free**.
4. Comparte el enlace `https://novela-ai.onrender.com` (o el dominio que Render asigne).

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/bs3690521/novela-ai)

Novela usa Gemini 3.5 Flash-Lite mediante la Interactions API. El plan gratuito de Render puede suspender la web después de un periodo sin actividad; la primera visita posterior puede tardar mientras el servicio despierta. Gemini tiene cuotas gratuitas sujetas a límites y disponibilidad que pueden cambiar. Novela limita además el servicio compartido a 60 mensajes por minuto.

La API key se configura como variable privada en Render: nunca la pongas en el código o en la página pública. En modo público, el botón de configuración no permite verla ni reemplazarla. Todas las personas comparten la cuota de Gemini de esa clave, por lo que la web es pública y no tiene cuentas de usuario.

## Ejecutar localmente

Requiere Node.js 20 o superior. Puedes pegar una API key en el botón **API** de Novela; se mantiene solo en la memoria del proceso.

```sh
export GEMINI_API_KEY="tu-clave"
node server.mjs
```

Abre `http://localhost:4173`. También puedes configurar Claude con `ANTHROPIC_API_KEY` y `NOVELA_PROVIDER=anthropic`.
