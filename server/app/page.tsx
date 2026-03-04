"use client";

import { useState, useEffect } from "react";

export default function Home() {
  const [status, setStatus] = useState<any>(null);

  useEffect(() => {
    fetch("/api/swiggy/status")
      .then((r) => r.json())
      .then(setStatus)
      .catch(() => setStatus({ authenticated: false, status: "error" }));
  }, []);

  return (
    <div style={{ maxWidth: 600, margin: "40px auto", fontFamily: "system-ui", padding: 20 }}>
      <h1>FoodLens Server</h1>
      <div style={{ padding: 16, borderRadius: 8, background: status?.authenticated ? "#065f46" : "#7f1d1d", color: "white", marginBottom: 20 }}>
        <strong>Swiggy MCP:</strong>{" "}
        {status?.authenticated ? "Connected" : "Not connected"}
      </div>
      {!status?.authenticated && (
        <div style={{ background: "#1e1e1e", color: "#d4d4d4", padding: 20, borderRadius: 8 }}>
          <h3 style={{ color: "#fbbf24", marginTop: 0 }}>Setup</h3>
          <p>1. Run: npx mcp-remote https://mcp.swiggy.com/im</p>
          <p>2. Complete Swiggy login in browser</p>
          <p>3. Restart this server</p>
        </div>
      )}
    </div>
  );
}
