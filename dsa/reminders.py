#!/usr/bin/env python3
"""Daily Mac notification.  python3 reminders.py on | off | test

`on` copies this file next to the database and asks launchd to run it every 5 minutes. Each run checks every profile:
past the reminder time, today's plan day not finished, not reminded yet today. Then it shows one notification.
The copy matters: macOS stops background jobs from reading ~/Documents, where the repo may live.
"""
import datetime as dt, os, plistlib, shutil, sqlite3, subprocess, sys
HOME = os.environ.get("DSA_HOME") or os.path.expanduser("~/Library/Application Support/dsa-daily" if sys.platform == "darwin" else "~/.dsa-daily")
LABEL = "local.dsa-daily.reminder"
PLIST = os.path.expanduser("~/Library/LaunchAgents/%s.plist" % LABEL)

def notify(title, text):
    if sys.platform != "darwin": raise RuntimeError("Notifications only work on a Mac.")
    subprocess.run(["/usr/bin/osascript", "-e", "on run a", "-e", "display notification (item 2 of a) with title (item 1 of a) sound name \"Glass\"", "-e", "end run", title, text], check=True)
def installed(): return sys.platform == "darwin" and os.path.exists(PLIST)
def _launchctl(*a): return subprocess.run(["/bin/launchctl", *a], capture_output=True, text=True)
def install():
    if sys.platform != "darwin": raise RuntimeError("Mac notifications can only be turned on from a Mac.")
    os.makedirs(HOME, exist_ok=True); os.makedirs(os.path.dirname(PLIST), exist_ok=True)
    copy = os.path.join(HOME, "reminders.py")
    if os.path.realpath(__file__) != os.path.realpath(copy): shutil.copyfile(__file__, copy)
    with open(PLIST, "wb") as f:
        plistlib.dump({"Label": LABEL, "ProgramArguments": [sys.executable, copy, "check"], "StartInterval": 300, "RunAtLoad": True,
                       "StandardErrorPath": os.path.join(HOME, "reminder.log")}, f)
    domain = "gui/%d" % os.getuid()
    _launchctl("bootout", domain + "/" + LABEL)
    r = _launchctl("bootstrap", domain, PLIST)
    if r.returncode:
        os.remove(PLIST)
        raise RuntimeError("macOS refused to schedule the reminder: " + r.stderr.strip())
def uninstall():
    if not installed(): return
    _launchctl("bootout", "gui/%d/%s" % (os.getuid(), LABEL)); os.remove(PLIST)
def due(c, now):
    """Profiles to remind right now."""
    today, clock = now.date().isoformat(), now.strftime("%H:%M")
    return c.execute("""select id, name, next_up from users where remind=1 and remind_at<=? and last_reminded<>? and not exists
        (select 1 from days where days.user=users.id and done_on=?)""", (clock, today, today)).fetchall()
def check():
    db = os.path.join(HOME, "dsa.db")
    if not os.path.exists(db): return
    c, now = sqlite3.connect(db, timeout=10), dt.datetime.now()
    for uid, name, nxt in due(c, now):
        notify("%s, today's hour is waiting" % name, (nxt or "Your next day is ready") + ". Open localhost:4321")
        c.execute("update users set last_reminded=? where id=?", (now.date().isoformat(), uid)); c.commit()
if __name__ == "__main__":
    what = sys.argv[1] if len(sys.argv) > 1 else ""
    if what == "check": check()
    elif what == "on": install(); print("Daily reminders are on. Set your time in the site under Profile.")
    elif what == "off": uninstall(); print("Daily reminders are off.")
    elif what == "test": notify("DSA Daily", "Reminders are working.")
    else: print(__doc__)
