# GeoCodile Archean desktop builds

The desktop app uses Tauri 2 and bundles the Python backend with PyInstaller. Its recovery snapshot is stored in the operating system's application-data directory. It does not require Python to be installed by the end user.

Build on each target operating system; the GitHub Actions workflow builds a Windows NSIS installer, Linux DEB and RPM packages, and a macOS DMG. Trigger **Desktop packages** from the Actions tab or push a version tag, then download its artifacts. The workflow does not publish a release. The resulting installers are unsigned and the macOS build is not notarized.

For a local build, install Python 3.11, Rust, Node.js and the Tauri 2 platform prerequisites. On Linux also install `rpm` for RPM output. From the repository root:

```sh
python -m pip install -r requirements.txt pyinstaller
python scripts/build_backend.py
npx --yes @tauri-apps/cli@^2 build --bundles deb,rpm
```

On Windows use `--bundles nsis` in the last command; on macOS use `--bundles dmg`. The generated packages are under `src-tauri/target/release/bundle/`. Build and test each platform on its own OS before distributing it.

On Fedora, install the generated RPM using the package manager; launching the executable in `target/release` runs the development build without installing it. The installed application appears in the application menu. On its first launch, it also creates a desktop shortcut if the desktop directory exists and no shortcut with that name already exists. The Linux packages install the Clutch MIME type and its egg icon. Project files are opened from the application's Open Project menu.

The desktop window asks for a destination when downloading a project or plot. The browser-only version uses the browser's download settings instead. Rebuild the Python backend when `index.html`, `Script`, `Style`, or Python code changes, because those files are bundled into the backend executable.
