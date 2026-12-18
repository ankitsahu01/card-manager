import { useEffect, useState } from "react";

const apiUrl = import.meta.env.VITE_API_URL as string | undefined;

export default function App() {
  const [status, setStatus] = useState<string>(
    apiUrl ? "Checking backend..." : "VITE_API_URL not set"
  );

  useEffect(() => {
    if (!apiUrl) return;
    fetch(`${apiUrl.replace(/\/$/, "")}/api/health`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((data) => setStatus(`Backend OK (${data.timestamp})`))
      .catch((err: Error) => setStatus(`Backend error: ${err.message}`));
  }, []);

  return (
    <main style={{ fontFamily: "system-ui, sans-serif", padding: "2rem" }}>
      <h1>Card Manager</h1>
      <p>Frontend is deployed.</p>
      <p>{status}</p>
    </main>
  );
}
