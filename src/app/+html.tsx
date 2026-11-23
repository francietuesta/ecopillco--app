import { ScrollViewStyleReset, useServerDocumentContext } from 'expo-router/html';
import { type PropsWithChildren } from 'react';

// Este archivo solo se ejecuta en Node.js durante el renderizado estático (web).
// Fija el idioma del documento en español para que el navegador no traduzca la app.
export default function Root({ children }: PropsWithChildren) {
  const { headNodes, bodyNodes, htmlAttributes, bodyAttributes } = useServerDocumentContext();

  return (
    <html {...htmlAttributes} lang="es">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />
        <meta name="theme-color" content="#0F62D6" />
        <meta property="og:type" content="website" />
        <meta property="og:title" content="EcoPillco" />
        <meta property="og:description" content="Recolección de residuos, reportes ciudadanos, cronograma y beneficios de Pillcomarca." />
        <meta property="og:image" content="/og-image.png" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content="EcoPillco" />
        <meta name="twitter:description" content="Recolección de residuos, reportes ciudadanos, cronograma y beneficios de Pillcomarca." />
        <meta name="twitter:image" content="/og-image.png" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <ScrollViewStyleReset />
        {headNodes}
      </head>
      <body {...bodyAttributes}>
        {children}
        {bodyNodes}
      </body>
    </html>
  );
}
