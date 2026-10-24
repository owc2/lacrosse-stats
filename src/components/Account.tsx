import { useDialogMotion } from "../motion";
import { useEffect, useRef, useState } from "react";
import { UserCircle, X, Check, LockKeyhole } from "lucide-react";
import { billing, openAccount, refreshAccount, useAccount } from "../account";
import { sync } from "../store";
export function AccountButton({
  onNavigate,
}: {
  onNavigate: (view: "my-games" | "my-teams" | "subscriptions") => void;
}) {
  const account = useAccount();
  const [menu, setMenu] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false),
    [logoutError, setLogoutError] = useState("");
  const menuRoot = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const close = (e: PointerEvent) => {
      if (!menuRoot.current?.contains(e.target as Node)) setMenu(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenu(false);
        if (menuRoot.current?.contains(document.activeElement))
          trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", escape);
    };
  }, []);
  const [open, setOpen] = useState(false),
    [upgrade, setUpgrade] = useState(false);
  useEffect(() => {
    const handler = (e: Event) => {
      setUpgrade((e as CustomEvent).detail?.upgrade ?? false);
      setOpen(true);
    };
    window.addEventListener("lacrosse:account", handler);
    return () => window.removeEventListener("lacrosse:account", handler);
  }, []);
  return (
    <>
      <div className="account-menu-root" ref={menuRoot}>
        <button
          ref={trigger}
          className="account-button"
          onClick={() => (account.user ? setMenu(!menu) : openAccount())}
          aria-expanded={account.user ? menu : undefined}
          aria-controls={account.user ? "account-navigation" : undefined}
          aria-label={account.user ? "Your account" : "Sign in"}
        >
          <UserCircle size={18} />
          <span>{account.user ? "Account" : "Sign in"}</span>
        </button>
        {account.user && (
          <div
            className="account-menu"
            data-open={menu}
            aria-hidden={!menu}
            inert={!menu}
            id="account-navigation"
            aria-label="Account navigation"
          >
            <p>{account.user.email}</p>
            {(
              [
                ["my-games", "My games"],
                ["my-teams", "My teams"],
                ["subscriptions", "Subscriptions"],
              ] as const
            ).map(([view, title]) => (
              <button
                key={view}
                onClick={() => {
                  setMenu(false);
                  onNavigate(view);
                }}
              >
                {title}
              </button>
            ))}
            <button
              disabled={loggingOut}
              onClick={async () => {
                setLoggingOut(true);
                setLogoutError("");
                try {
                  await sync();
                  const response = await fetch("/lacrosse/api/auth/logout", {
                    method: "POST",
                  });
                  if (!response.ok)
                    throw Error("Unable to log out. Please try again.");
                  await refreshAccount();
                  setMenu(false);
                } catch (error) {
                  setLogoutError(
                    error instanceof Error
                      ? error.message
                      : "Unable to log out. Please try again.",
                  );
                } finally {
                  setLoggingOut(false);
                }
              }}
            >
              {loggingOut ? "Logging out…" : "Log out"}
            </button>
            {logoutError && (
              <p role="alert" className="account-error">
                {logoutError}
              </p>
            )}
          </div>
        )}
      </div>
      {open && (
        <AccountModal upgrade={upgrade} onClose={() => setOpen(false)} />
      )}
    </>
  );
}
function AccountModal({
  upgrade,
  onClose,
}: {
  upgrade: boolean;
  onClose: () => void;
}) {
  const account = useAccount(),
    dialog = useRef<HTMLDialogElement>(null);
  const closeAnimated = useDialogMotion(dialog);
  const close = () => closeAnimated(onClose);
  const [register, setRegister] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    dialog.current?.showModal();
    return () => {};
  }, []);
  async function authenticate(form: HTMLFormElement) {
    setBusy(true);
    setError("");
    const f = new FormData(form);
    try {
      const r = await fetch(
        `/lacrosse/api/auth/${register ? "register" : "login"}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: f.get("email"),
            password: f.get("password"),
            website: f.get("website"),
          }),
        },
      );
      const result = (await r.json()) as { error: string };
      if (!r.ok) throw Error(result.error);
      await refreshAccount();
      await sync();
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to sign in");
    } finally {
      setBusy(false);
    }
  }
  async function subscribe(path: "checkout" | "portal") {
    setBusy(true);
    try {
      await billing(path);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to open billing");
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className="modal account-modal"
      aria-labelledby="account-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <div className="section-title">
        <span className="account-symbol">
          <LockKeyhole size={20} />
        </span>
        <button
          className="icon-button"
          aria-label="Close account"
          onClick={close}
        >
          <X size={20} />
        </button>
      </div>
      {!account.user ? (
        <>
          <span className="eyebrow">YOUR GAME. YOUR ACCOUNT.</span>
          <h2 id="account-title">
            {register ? "Create your account." : "Sign in to save your games."}
          </h2>
          <p>
            Save recordings to your account and pick them up on another device.
          </p>
          <p className="hint">
            By continuing, you agree to the{" "}
            <a href="/lacrosse/terms/" target="_blank" rel="noopener">
              Terms of use (new tab)
            </a>
            . Read the{" "}
            <a href="/lacrosse/privacy/" target="_blank" rel="noopener">
              Privacy policy (new tab)
            </a>
            , including browser storage and optional AI processing.
          </p>
          <div className="social-signin">
            <button
              className="secondary"
              disabled={busy}
              onClick={() => {
                if (!account.providers.google) {
                  setError(
                    "Google sign-in is unavailable. Please use email for now.",
                  );
                  return;
                }
                location.assign("/lacrosse/api/auth/google");
              }}
            >
              Continue with Google
            </button>
            <span className="hint">or continue with email</span>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void authenticate(e.currentTarget);
            }}
          >
            <div hidden aria-hidden="true">
              <label>
                Leave empty
                <input
                  name="website"
                  type="text"
                  autoComplete="off"
                  tabIndex={-1}
                />
              </label>
            </div>
            <label>
              Email
              <input
                type="email"
                name="email"
                autoComplete="email"
                required
                maxLength={254}
              />
            </label>
            <label>
              Password
              <input
                type="password"
                aria-label="Password"
                name="password"
                autoComplete={register ? "new-password" : "current-password"}
                required
                minLength={12}
                maxLength={128}
              />
              <span className="hint">At least 12 characters.</span>
            </label>
            <button className="primary auth-submit" disabled={busy}>
              {busy ? "Please wait…" : register ? "Create account" : "Sign in"}
            </button>
          </form>

          <button
            className="text-button"
            disabled={busy}
            onClick={() => {
              setRegister(!register);
              setError("");
            }}
          >
            {register
              ? "Already have an account? Sign in"
              : "New here? Create an account"}
          </button>
        </>
      ) : (
        <>
          <span className="eyebrow">
            {account.subscribed ? "LACROSSE STATS PRO" : "YOUR NEXT CHAPTER"}
          </span>
          <h2 id="account-title">
            {account.subscribed
              ? "Every game. All yours."
              : upgrade
                ? "Keep every game."
                : "Your account."}
          </h2>
          <p className="account-email">{account.user.email}</p>
          <div className="plan">
            <span>
              {account.subscribed ? "Pro membership" : "Lacrosse Stats Pro"}
            </span>
            <strong>
              $29.99<small>/ month</small>
            </strong>
            <p>
              Unlimited game, practice, and full-season spreadsheet downloads.
            </p>
            <ul>
              <li>
                <Check size={16} />
                Players, Events, and Games sheets
              </li>
              <li>
                <Check size={16} />
                XLSX and CSV downloads
              </li>
              <li>
                <Check size={16} />
                Cancel through the billing portal
              </li>
            </ul>
          </div>
          {!account.subscribed && (
            <p className="hint">
              {account.freeGame
                ? "Your free recording has been used. You can still download that recording again."
                : "Your first recording download is free. Choose a game or practice in Stats & downloads."}
            </p>
          )}
          {account.subscribed ? (
            <button
              className="primary auth-submit"
              disabled={busy}
              onClick={() => void subscribe("portal")}
            >
              Manage subscription
            </button>
          ) : (
            <>
              <button
                className="primary auth-submit"
                disabled={busy || !account.billingReady}
                onClick={() => void subscribe("checkout")}
              >
                Subscribe for $29.99/month
              </button>
              <p className="hint">
                Renews monthly until canceled in the billing portal. Review{" "}
                <a href="/lacrosse/terms/" target="_blank" rel="noopener">
                  Terms of use (new tab)
                </a>{" "}
                and{" "}
                <a href="/lacrosse/refunds/" target="_blank" rel="noopener">
                  cancellation and refund information
                </a>{" "}
                before checkout.
              </p>
              {!account.billingReady && (
                <p className="hint billing-note">
                  Subscriptions are coming soon. No payment is collected yet.
                </p>
              )}
            </>
          )}
          <button
            className="text-button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await sync();
              const response = await fetch("/lacrosse/api/auth/logout", {
                method: "POST",
              });
              if (!response.ok) {
                setError("Unable to sign out. Please try again.");
                setBusy(false);
                return;
              }
              await refreshAccount();
              close();
            }}
          >
            Sign out
          </button>
        </>
      )}
      <p className="account-error" role="alert">
        {error}
      </p>
    </dialog>
  );
}

export function Subscriptions() {
  const account = useAccount();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <section className="subscriptions-page">
      <span className="eyebrow">YOUR ACCOUNT</span>
      <h1>Subscriptions</h1>
      <div className="card subscription-panel">
        <h2>{account.subscribed ? "Lacrosse Stats Pro" : "Lacrosse Stats"}</h2>
        <p>{account.user?.email}</p>
        <div className="plan">
          <strong>
            $29.99<small>/ month</small>
          </strong>
          <p>
            Unlimited game, practice, and full-season spreadsheet downloads.
            Tracking is free.
          </p>
        </div>
        <p>
          {account.subscribed
            ? "Your Pro subscription is active."
            : account.freeGame
              ? "Your free recording download has been used. You can download that recording again."
              : "Your first recording download is free."}
        </p>
        <button
          className="primary"
          disabled={busy || !account.billingReady}
          onClick={async () => {
            setBusy(true);
            try {
              await billing(account.subscribed ? "portal" : "checkout");
            } catch (e) {
              setError(
                e instanceof Error ? e.message : "Unable to open billing",
              );
              setBusy(false);
            }
          }}
        >
          {busy
            ? "Opening…"
            : account.subscribed
              ? "Manage subscription"
              : "Subscribe for $29.99/month"}
        </button>
        {!account.billingReady && (
          <p className="hint">
            Subscriptions are coming soon. No payment is collected yet.
          </p>
        )}
        <p className="hint">
          Renews monthly until canceled through the billing portal. Review the{" "}
          <a href="/lacrosse/terms/" target="_blank" rel="noopener">
            Terms of use (new tab)
          </a>
          ,{" "}
          <a href="/lacrosse/privacy/" target="_blank" rel="noopener">
            Privacy policy (new tab)
          </a>
          , and{" "}
          <a href="/lacrosse/refunds/" target="_blank" rel="noopener">
            cancellation and refund information (new tab)
          </a>{" "}
          before checkout.
        </p>
        <p role="alert">{error}</p>
        <button className="text-button" onClick={() => openAccount()}>
          Account settings & sign out
        </button>
      </div>
    </section>
  );
}
