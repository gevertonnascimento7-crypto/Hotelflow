"use client";

import { ErrorView } from "@/components/error-view";
import "./globals.css";

export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  return (
    <html lang="pt-BR">
      <body className="font-sans">
        <ErrorView error={error} />
      </body>
    </html>
  );
}
