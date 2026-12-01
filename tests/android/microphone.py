"""Use the Android permission sheet and the installed release WebView as a player would."""
import re
import subprocess
import time
import xml.etree.ElementTree as ET

PACKAGE = "com.guitar.fretboardhero"


def adb(*args, check=True):
    return subprocess.run(["adb", *args], check=check, capture_output=True, text=True, timeout=20)


def find_control(label, *, resource="", prefix=False):
    deadline = time.monotonic() + 55
    visible = []
    while time.monotonic() < deadline:
        try:
            result = adb("shell", "uiautomator", "dump", "--compressed", "/sdcard/window.xml", check=False)
        except subprocess.TimeoutExpired:
            continue
        if "dumped" not in result.stdout.lower():
            time.sleep(0.5)
            continue
        tree = ET.fromstring(adb("exec-out", "cat", "/sdcard/window.xml").stdout)
        visible = []
        for node in tree.iter("node"):
            attrs = node.attrib
            names = [name for name in (attrs["text"], attrs["content-desc"]) if name]
            visible.extend(names)
            id_matches = resource and attrs["resource-id"].split("/")[-1] == resource
            name_matches = any(name.casefold() == label.casefold() or
                               (prefix and name.casefold().startswith(label.casefold())) for name in names)
            if id_matches or name_matches:
                bounds = list(map(int, re.findall(r"-?\d+", attrs["bounds"])))
                if len(bounds) == 4 and bounds[2] > bounds[0] and bounds[3] > bounds[1]:
                    return (bounds[0] + bounds[2]) // 2, (bounds[1] + bounds[3]) // 2
        time.sleep(0.5)
    raise AssertionError(f"Missing {label!r}. Last visible controls: {visible}")


def tap(label, **options):
    x, y = find_control(label, **options)
    adb("shell", "input", "tap", str(x), str(y))


def expect_capture(active):
    deadline = time.monotonic() + 30
    while time.monotonic() < deadline:
        status = adb("shell", "cmd", "appops", "get", PACKAGE, "RECORD_AUDIO").stdout
        if ("(running)" in status or "duration=-1" in status) == active:
            return
        time.sleep(0.5)
    raise AssertionError(f"Expected active recording={active}. Android app ops: {status}")


adb("shell", "am", "start", "-W", "-n", f"{PACKAGE}/com.guitar.fretboardhero.MainActivity")
tap("Tuner", resource="homeTuner", prefix=True)
tap("While using the app", resource="permission_allow_foreground_only_button")
app_info = adb("shell", "dumpsys", "package", PACKAGE).stdout
assert "android.permission.RECORD_AUDIO: granted=true" in app_info
expect_capture(True)
adb("shell", "input", "keyevent", "KEYCODE_HOME")
expect_capture(False)
print("Android release WebView opened the microphone after consent and released it in the background.")
