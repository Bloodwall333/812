#!/usr/bin/env bash
set -euo pipefail
cd android/console
revision=29e2f153cbc2434c7a448b16125cd800889ccf15
git init -q upstream
git -C upstream fetch --depth=1 https://github.com/termux/termux-app.git "$revision"
git -C upstream checkout -q --detach "$revision"
mkdir -p notices
cp upstream/LICENSE.md notices/Termux.md
# Android must composite the wallpaper behind the terminal canvas.
sed -i '/public boolean isOpaque()/,+1s/return true;/return false;/' upstream/terminal-view/src/main/java/com/termux/view/TerminalView.java
# Use owned descriptor duplicates instead of reflection into Android's private fields.
sed -i -e '/final FileDescriptor terminalFileDescriptorWrapped =/c\        final int pty = mTerminalFileDescriptor;' \
 -e 's/new FileInputStream(terminalFileDescriptorWrapped)/new android.os.ParcelFileDescriptor.AutoCloseInputStream(android.os.ParcelFileDescriptor.fromFd(pty))/' \
 -e 's/new FileOutputStream(terminalFileDescriptorWrapped)/new android.os.ParcelFileDescriptor.AutoCloseOutputStream(android.os.ParcelFileDescriptor.fromFd(pty))/' \
 -e '/private static FileDescriptor wrapFileDescriptor/,/^    }/d' \
 upstream/terminal-emulator/src/main/java/com/termux/terminal/TerminalSession.java
