# Novela

Asistente de IA en español con Google Gemini, Groq y Anthropic Claude. Con Gemini también puedes buscar información actual en la web y crear imágenes. El micrófono permite dictar mensajes y escuchar las respuestas con las funciones de voz del navegador.

## Publicar gratis en Render

1. Crea una API key en [Google AI Studio](https://aistudio.google.com/app/apikey), usando la misma cuenta con la que configuraste Gemini.
2. Pulsa **Deploy to Render** y conecta tu cuenta de GitHub.
3. En Render, completa `GEMINI_API_KEY` con tu clave de Google y crea el servicio con el plan **Free**.
4. Comparte el enlace `https://novela-ai.onrender.com` (o el dominio que Render asigne).

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/bs3690521/novela-ai)

Novela usa Gemini 3.5 Flash-Lite mediante la Interactions API. El plan gratuito de Render puede suspender la web después de un periodo sin actividad; la primera visita posterior puede tardar mientras el servicio despierta. La disponibilidad y las cuotas gratuitas de Gemini dependen de la cuenta y pueden cambiar. Novela limita además el servicio compartido a 60 mensajes por minuto.

La API key se configura como variable privada en Render: nunca la pongas en el código o en la página pública. En modo público, el botón de configuración no permite verla ni reemplazarla. Todas las personas comparten la cuota de Gemini de esa clave, por lo que la web es pública y no tiene cuentas de usuario. La búsqueda web y la generación de imágenes requieren Gemini; Google puede aplicarles límites o cargos según la cuenta y el modelo. Novela limita la generación compartida a cinco imágenes por minuto. El dictado convierte voz a texto en el navegador antes de enviar el mensaje; las imágenes creadas solo se conservan mientras la conversación siga abierta.

Puedes cambiar el modelo de imágenes con la variable opcional `GEMINI_IMAGE_MODEL`. El valor predeterminado es `gemini-2.5-flash-image`.

## Ejecutar localmente

Requiere Node.js 20 o superior. Puedes pegar una API key en el botón **API** de Novela; se mantiene solo en la memoria del proceso.

```sh
export GEMINI_API_KEY="tu-clave"
node server.mjs
```

Abre `http://localhost:4173`. La app usa Gemini con la Interactions API; también puedes configurar Groq o Claude con sus respectivas API keys.
