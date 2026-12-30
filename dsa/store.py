"""SQLite storage. Lives outside the repo so your progress is never committed and survives re-cloning."""
import hashlib, hmac, os, secrets, sqlite3, sys
HOME = os.environ.get("DSA_HOME") or os.path.expanduser("~/Library/Application Support/dsa-daily" if sys.platform == "darwin" else "~/.dsa-daily")
DB = os.path.join(HOME, "dsa.db")
SCHEMA = """
create table if not exists users(id integer primary key, name text unique collate nocase, salt text, hash text, created text,
  goal text default '', lang text default 'java', pace text default 'daily', remind integer default 1, remind_at text default '18:00',
  last_reminded text default '', next_up text default '');
create table if not exists sessions(token text primary key, user integer);
create table if not exists progress(user integer, problem text, solved_on text, attempts integer default 0, passes integer default 0, hints integer default 0,
  saw_solution integer default 0, due text, gap integer default 0, rating text, note text default '', primary key(user, problem));
create table if not exists drafts(user integer, problem text, lang text, code text, primary key(user, problem, lang));
create table if not exists tasks(user integer, day integer, key text, done_on text, primary key(user, day, key));
create table if not exists days(user integer, day integer, done_on text, primary key(user, day));
create table if not exists active(user integer, date text, primary key(user, date));
create table if not exists picks(user integer, day integer, problem text, done integer default 0, primary key(user, day, problem));
create table if not exists mocks(id integer primary key, user integer, day integer, problem text, date text, passed integer, minutes integer);
"""
def connect():
    c = sqlite3.connect(DB, timeout=10)
    c.row_factory = sqlite3.Row
    return c
def init():
    os.makedirs(HOME, mode=0o700, exist_ok=True)
    c = connect(); c.executescript(SCHEMA)
    have = {r["name"] for r in c.execute("pragma table_info(progress)")}
    for col, kind in (("base", "integer default 0"), ("last_on", "text"), ("slow_ok", "integer default 0")):     # added after the first release
        if col not in have: c.execute("alter table progress add column %s %s" % (col, kind))
    c.commit(); c.close()
    os.chmod(DB, 0o600)
def _hash(pw, salt): return hashlib.pbkdf2_hmac("sha256", pw.encode(), bytes.fromhex(salt), 300000).hex()
def make_hash(pw):
    salt = secrets.token_hex(16)
    return salt, _hash(pw, salt)
def check_pw(row, pw): return hmac.compare_digest(row["hash"], _hash(pw, row["salt"]))
def new_session(c, uid):
    t = secrets.token_urlsafe(32)
    c.execute("insert into sessions values(?,?)", (hashlib.sha256(t.encode()).hexdigest(), uid))
    return t
def session_user(c, t):
    return c.execute("select u.* from sessions s join users u on u.id=s.user where token=?", (hashlib.sha256(t.encode()).hexdigest(),)).fetchone() if t else None
def end_session(c, t): c.execute("delete from sessions where token=?", (hashlib.sha256(t.encode()).hexdigest(),))
