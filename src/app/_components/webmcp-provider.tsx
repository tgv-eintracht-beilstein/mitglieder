"use client";

import { useEffect } from "react";
import { registerPortalTools } from "@/lib/webmcp";

/** Registriert die datensparsamen WebMCP-Werkzeuge, wenn der Browser WebMCP unterstützt. */
export default function WebMcpProvider() {
  useEffect(() => registerPortalTools(document, navigator, (pfad) => window.location.assign(pfad)), []);
  return null;
}
