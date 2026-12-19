"use client";

import { useEffect, useState } from "react";

const SESSION_SECONDS = 5 * 60 * 60;

export default function CloudPCPage() {
const [running, setRunning] = useState(false);
const [seconds, setSeconds] = useState(SESSION_SECONDS);

useEffect(() => {
if (!running) return;

const timer = window.setInterval(() => {
  setSeconds((current) => {
    if (current <= 1) {
      window.clearInterval(timer);
      setRunning(false);
      return 0;
    }
    return current - 1;
  });
}, 1000);

return () => window.clearInterval(timer);

}, [running]);

function startSession() {
setSeconds(SESSION_SECONDS);
setRunning(true);
}

function stopSession() {
setRunning(false);
setSeconds(SESSION_SECONDS);
}

function formatTime(value: number) {
const hours = Math.floor(value / 3600);
const minutes = Math.floor((value % 3600) / 60);
const secs = value % 60;

return [hours, minutes, secs]
  .map((part) => String(part).padStart(2, "0"))
  .join(":");

}

return (
<section className="cloud-pc-page">
<div className="cloud-pc-header">
<div>
<span className="muted">FLIX WORKSPACE</span>
<h1>Cloud PC</h1>
<p>Manage your virtual desktop session.</p>
</div>
<span className="cloud-pc-badge">
{running ? "SESSION ACTIVE" : "SESSION STOPPED"}
</span>
</div>

  <div className="cloud-pc-card">
    <div className="cloud-pc-icon">▣</div>
    <h2>FLIX Virtual Desktop</h2>
    <p>Windows Cloud PC</p>

    <div className="cloud-pc-timer">
      {formatTime(seconds)}
    </div>

    <span className="muted">MAXIMUM SESSION: 5 HOURS</span>

    <div className="cloud-pc-status">
      <span className={running ? "status-dot active" : "status-dot"} />
      {running ? "Demo session running" : "No active session"}
    </div>

    <div className="cloud-pc-actions">
      <button
        className="button button-primary"
        onClick={startSession}
        disabled={running}
      >
        Start Session
      </button>

      <button
        className="button button-outline"
        onClick={stopSession}
        disabled={!running}
      >
        Stop Session
      </button>
    </div>

    <p className="cloud-pc-notice">
      Demo only: no real virtual machine is connected yet.
      Closing this page may reset the timer.
    </p>
  </div>

  <div className="cloud-pc-info">
    <h3>Session Information</h3>
    <p>Desktop: Windows Cloud PC (planned)</p>
    <p>Session limit: 5 hours</p>
    <p>Connection: Not configured</p>
    <p>Virtual machine: Not provisioned</p>
  </div>
</section>

);
}
