// How electron-builder packs the app that scripts/package.mjs has laid out. The same for the three systems.
import path from "node:path";

const here = import.meta.dirname;

/** `app`: the folder that goes in as app.asar; `pure`: the folder that holds the agent; `licences`: the file with those of what is inside; `out`: where it is written. */
export const configOf = ({ app, pure, licences, out, electron }) => ({
  appId: "dev.pure-agent.studio",
  productName: "Pure Studio",
  copyright: "Copyright (c) 2026 Pure Agent contributors",
  directories: { app, output: out, buildResources: path.join(here, "icons") },
  electronVersion: electron,
  // biome-ignore lint/suspicious/noTemplateCurlyInString: electron-builder fills it in
  artifactName: "Pure-Studio-${version}-${os}-${arch}.${ext}",
  // What is native is there already, for each system.
  npmRebuild: false,
  // Nothing is published, and nobody is asked for a newer version.
  publish: null,
  // The languages of the app; what Chromium itself writes follows the first that fits.
  electronLanguages: ["en-US", "zh-CN", "zh-TW"],
  // Programs and libraries are started by the system, which can't read the archive.
  asar: { smartUnpack: false },
  asarUnpack: ["node_modules/node-pty/**"],
  extraResources: [
    // electron-builder leaves out a node_modules right below `from`, so it is given the folder above.
    { from: pure, to: "." },
    { from: licences, to: "licences.txt" },
  ],
  electronFuses: {
    // The agent runs on the Node inside, and pure starts the workers of a swarm the same way (src/main/agent/launch.ts). Who may
    // set variables for the app can start any program, so the next one, which a company's certificates need, stays too.
    runAsNode: true,
    enableNodeOptionsEnvironmentVariable: true,
    enableNodeCliInspectArguments: false,
    // Only our own code, as it was packed.
    onlyLoadAppFromAsar: true,
    enableEmbeddedAsarIntegrityValidation: true,
    // The sign-ins of web pages. A Mac allows it only to signed apps, and Linux needs a keyring that may be missing.
    enableCookieEncryption: process.platform === "win32",
    // The window is a file, whose parts are modules.
    grantFileProtocolExtraPrivileges: true,
  },
  win: {
    target: "nsis",
    icon: "icon.ico",
  },
  nsis: {
    // One click, for this user, without administrator rights.
    oneClick: true,
    perMachine: false,
    createDesktopShortcut: false,
    differentialPackage: false,
    // It would ask for administrator rights, which nothing here needs.
    packElevateHelper: false,
    uninstallDisplayName: "Pure Studio",
    include: path.join(here, "installer.nsh"),
  },
  mac: {
    target: "dmg",
    icon: "icon.icns",
    category: "public.app-category.developer-tools",
    // Signed by nobody, as Apple silicon runs nothing without any signature.
    identity: "-",
    hardenedRuntime: false,
    extendInfo: { NSMicrophoneUsageDescription: "Pure Studio writes down what you say into the message box." },
  },
  linux: {
    target: ["AppImage", "tar.gz"],
    icon: "linux",
    category: "Development",
    executableName: "pure-studio",
  },
});
