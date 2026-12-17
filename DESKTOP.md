# GeoCodile Proterozoic desktop builds

Current release evidence and outstanding platform checks are tracked in `RELEASE_READINESS_FA.md` and `DESKTOP_EXPORT_REVIEW_FA.md`.

The desktop app uses Tauri 2 and bundles the Python backend with PyInstaller. Its recovery snapshot is stored in the operating system's application-data directory. It does not require Python to be installed by the end user.

Build on each target operating system; the GitHub Actions workflow builds a Windows NSIS installer, Linux DEB and RPM packages, and a macOS DMG. Trigger **Desktop packages** from the Actions tab or push a version tag, then download its artifacts. The workflow does not publish a release. The resulting installers are unsigned and the macOS build is not notarized.

For a local build, install Python 3.11, Rust, Node.js and the Tauri 2 platform prerequisites. On Linux also install `rpm` for RPM output. From the repository root:

```sh
python -m pip install -r requirements.txt pyinstaller
python scripts/build_backend.py
npx --yes @tauri-apps/cli@^2 build --bundles deb,rpm
```

On Windows use `--bundles nsis` in the last command; on macOS use `--bundles dmg`. The generated packages are under `src-tauri/target/release/bundle/`. Build and test each platform on its own OS before distributing it.

Plot exports use CairoSVG, Pillow and the native Cairo library. Install Cairo for the target system and set `GEOCODILE_CAIRO_LIBRARY` to the full path of the native library before running `scripts/build_backend.py`: `libcairo-2.dll` on Windows, `libcairo.2.dylib` on macOS, or `libcairo.so.2` on Linux. On Windows the variable is required; on other platforms setting it explicitly includes Cairo in the package instead of relying on a system installation. Ensure the library architecture matches the Python interpreter and target. The desktop workflow installs Cairo and supplies this path for each build.

After building, run `python scripts/check_desktop_backend.py dist/geocodile-backend` (use `dist/geocodile-backend.exe` on Windows). It starts the packaged backend, checks its host and origin restrictions, loads the bundled frontend, checks Harker and shared SVG-based PNG, JPEG, TIFF, SVG and PDF exports over HTTP, and verifies shutdown when the parent closes its input. On Windows it removes the build-time Cairo directory from PATH during this test. This smoke test does not replace testing the installed Tauri application and native save dialog on each target OS.

On Fedora, install the generated RPM using the package manager; launching the executable in `target/release` runs the development build without installing it. The installed application appears in the application menu. On its first launch, it also creates a desktop shortcut if the desktop directory exists and no shortcut with that name already exists. The Linux packages install the Clutch MIME type and its egg icon. Project files are opened from the application's Open Project menu.

The application identifier remains `org.geocodile.desktop` so the existing application-data location can be reused. Linux packages declare replacement of the older `geo-codile-archean` package: DEB uses Conflicts/Replaces for versions below 0.1.0 and RPM uses an unversioned Obsoletes. Use the distribution package manager for the upgrade. An old desktop shortcut can remain alongside the new one; it is not removed automatically. Upgrades on Windows and macOS, and preservation of real user data on each platform, still require testing before distribution.

The desktop window asks for a destination when downloading a project or plot. The browser-only version uses the browser's download settings instead. Rebuild the Python backend when `index.html`, `Script`, `Style`, or Python code changes, because those files are bundled into the backend executable.
