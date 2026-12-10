"use client";

import { useEffect, useState } from "react";
import PmLogin from "../../pm/pm-login";
import { projectLoginDestination } from "../../../lib/erp/project-link.mjs";

export default function LoginPage() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("password") === "updated") {
      setMessage("Masuk kembali dengan kata sandi baru.");
    }
  }, []);
  async function login(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch("/api/erp-auth/login", { method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: fields.get("username"), password: fields.get("password") }) });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error);
      window.location.replace(projectLoginDestination(result.home, new URLSearchParams(window.location.search)));
    } catch (error) {
      setMessage(error.message || "Login gagal.");
      setBusy(false);
    }
  }
  return <PmLogin onSubmit={login} busy={busy} message={message} label="Login Skydio ERP" theme="erp"/>;
}
