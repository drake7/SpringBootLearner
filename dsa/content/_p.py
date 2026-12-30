"""Small helper for declaring problems. `sig` looks like: "twoSum(nums:int[], target:int)->int[]"."""
import re
ALL = []

def _params(s):
    s = s.strip()
    return [[x.strip() for x in p.split(":")] for p in re.split(r",\s*(?=\w+:)", s)] if s else []

def _sig(s):
    m = re.match(r"(\w+)\((.*)\)->(.+)$", s.strip())
    return {"name": m.group(1), "params": _params(m.group(2)), "ret": m.group(3).strip()}

def P(id, week, title, level, topic, text, sig, tests, want, hints, why, cost, py, java, cmp="exact"):
    ALL.append(dict(id=id, week=week, title=title, level=level, topic=topic, text=text.strip(), kind="fn",
        sig=_sig(sig), tests=tests, want=want, hints=hints, why=why.strip(), cost=cost,
        py=py.strip("\n"), java=java.strip("\n"), cmp=cmp))

def D(id, week, title, level, topic, text, cls, ctor, methods, tests, want, hints, why, cost, py, java):
    """Class-design problem. A test is [ctor_args, [method, args], [method, args], ...]."""
    ALL.append(dict(id=id, week=week, title=title, level=level, topic=topic, text=text.strip(), kind="cls",
        cls=cls, ctor=_params(ctor), methods=[_sig(m) for m in methods], tests=tests, want=want, hints=hints,
        why=why.strip(), cost=cost, py=py.strip("\n"), java=java.strip("\n"), cmp="exact"))
