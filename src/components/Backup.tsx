import { useState } from "react";
import { Download, Upload } from "lucide-react";
import { backup, restoreBackup } from "../store";
export function Backup() {
  const [message, setMessage] = useState("");
  return (
    <section className="card backup-card">
      <div>
        <h2>Keep a copy.</h2>
        <p>
          Save a device backup to restore your roster, games, and events in
          another browser.
        </p>
        <p className="hint">
          Backups contain your roster and recordings. Keep them somewhere safe.
          Restoring replaces the current library and saves it to your account
          when signed in.
        </p>
      </div>
      <div className="backup-actions">
        <button
          className="secondary"
          onClick={() => {
            const url = URL.createObjectURL(
              new Blob([JSON.stringify(backup(), null, 2)], {
                type: "application/json",
              }),
            );
            const a = document.createElement("a");
            a.href = url;
            a.download = "lacrosse-backup.json";
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
          }}
        >
          <Download size={16} />
          Save backup
        </button>
        <label className="secondary video-load">
          <Upload size={16} />
          Restore backup
          <input
            type="file"
            accept=".json,application/json"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              try {
                if (file.size > 8 * 1024 * 1024)
                  throw Error("Backup exceeds 8 MB");
                restoreBackup(JSON.parse(await file.text()));
                setMessage("Backup restored. Reloading your workspace…");
                setTimeout(() => location.reload(), 500);
              } catch (error) {
                setMessage(
                  error instanceof Error
                    ? error.message
                    : "Unable to restore backup",
                );
              }
              e.target.value = "";
            }}
          />
        </label>
      </div>
      <p role="status">{message}</p>
    </section>
  );
}
