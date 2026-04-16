import type { ChatBootstrapPayload } from "@afteru/shared";

const initialBootstrap: ChatBootstrapPayload = {
  threadType: "direct",
  currentUser: {
    email: "migration@afteru.local",
    name: "Migration Track",
    avatarUrl: "",
    avatarInitial: "A"
  },
  currentUserCrypto: {
    email: "migration@afteru.local",
    cryptoVersion: null,
    publicKey: null,
    privateKeyBox: null
  },
  threadLabel: "Parallel React Workspace"
};

export function App() {
  return (
    <main className="migrationAppShell">
      <section className="migrationCard">
        <span className="migrationEyebrow">Safe Migration Track</span>
        <h1 className="migrationTitle">React + TypeScript workspace added in parallel</h1>
        <p className="migrationCopy">
          This frontend is intentionally not wired into the live PHP app yet. It exists so we can
          port routes feature by feature without risking accounts, messages, or encryption access.
        </p>
        <dl className="migrationFacts">
          <div>
            <dt>Current thread type</dt>
            <dd>{initialBootstrap.threadType}</dd>
          </div>
          <div>
            <dt>Current label</dt>
            <dd>{initialBootstrap.threadLabel}</dd>
          </div>
          <div>
            <dt>Compatibility rule</dt>
            <dd>Old message formats stay readable before any route cutover.</dd>
          </div>
        </dl>
      </section>
    </main>
  );
}
