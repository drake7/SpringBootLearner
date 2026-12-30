"""Speed checks and cost questions.

SPEED: id -> (expression that builds a big input, N for Python, N for Java, target, nudge)
The expression may use N, rnd (a seeded random.Random) and builtins. Model answers finish in well under a second.
"""
SPEED = {
"first-repeat-charge": ("[list(range(N))]", 60000, 400000, "O(n)", "Are you scanning the earlier ids again for each one? A set answers that in one step."),
"pair-to-balance": ("[list(range(0, 2*N, 2)), 4*N - 6]", 60000, 400000, "O(n)", "You may be trying every pair. For each amount, look its partner up in a map."),
"group-scrambled-tags": ("[[''.join(chr(97 + (i // 26**p) % 26) for p in range(5)) for i in range(N)]]", 20000, 60000, "O(n · k log k)", "Comparing each tag with the others is quadratic. Give each group one key and use a map."),
"top-followed": ("[['u%d' % (i * 7919 % N) for i in range(N)], 5]", 40000, 150000, "O(n log n)", "Counting each name with its own scan is quadratic. Count them all in one pass with a map."),
"login-streak": ("[list(range(N, 0, -1))]", 60000, 400000, "O(n)", "On one long run, are you recounting from every day? Only start where the day before is missing."),
"zero-triples": ("[[rnd.randint(-10**7, 10**7) for _ in range(N)]]", 1000, 4500, "O(n²)", "Three nested loops is cubic. Sort, fix one number, and sweep two pointers for the rest."),
"rain-barrel-walls": ("[[rnd.randint(1, 1000) for _ in range(N)]]", 40000, 400000, "O(n)", "You may be trying every pair. Start at both ends and move the shorter side."),
"one-good-trade": ("[[rnd.randint(1, 10**6) for _ in range(N)]]", 40000, 400000, "O(n)", "You may be trying every buy and sell. Carry the lowest price so far instead."),
"busiest-stretch": ("[[rnd.randint(0, 500) for _ in range(N)], N // 2]", 80000, 600000, "O(n)", "Are you adding up each window from scratch? Add the new value and subtract the old one."),
"longest-fresh-run": ("[''.join(chr(0x4e00 + i % 18000) for i in range(N))]", 36000, 200000, "O(n)", "Are you restarting from each position? Keep one window and only move its edges forward."),
"ledger-streaks": ("[[rnd.randint(-5, 5) for _ in range(N)], 4]", 40000, 400000, "O(n)", "Checking every start and end is quadratic. Use a running total and a map of earlier totals."),
"few-kinds": ("[[i % 50 for i in range(N)], 60]", 40000, 300000, "O(n)", "Are you restarting from each position? Keep one window with counts."),
"next-busier-day": ("[list(range(N, 0, -1))]", 40000, 400000, "O(n)", "You may be scanning ahead from each day. Keep the waiting days on a stack."),
"largest-billboard": ("[[1 + i * 1000 // N for i in range(N)]]", 40000, 300000, "O(n)", "Stretching each building left and right is quadratic. A rising stack finds both edges as you go."),
"smallest-batch-limit": ("[[rnd.randint(500, 1000) for _ in range(N)], 5]", 30000, 200000, "O(n log(sum))", "Are you trying limits one at a time? If one works, all bigger ones do, so binary search."),
"maintenance-windows": ("[[[i * 3, i * 3 + 1] for i in range(N)][::-1]]", 40000, 200000, "O(n log n)", "Comparing each window with all the merged ones is quadratic. Sort by start first."),
"rooms-needed": ("[[[i, i + N] for i in range(N)]]", 30000, 150000, "O(n log n)", "Are you scanning all the rooms each time? A min-heap gives the earliest free one."),
"match-orders": ("[[[0, i + 1, 1] for i in range(N)] + [[1, 1, 1] for i in range(N)]]", 20000, 100000, "O(n log n)", "Searching all waiting orders each time is quadratic. Keep a heap for each side."),
"merge-many-logs": ("[[[i + j * N for j in range(4)] for i in range(N)]]", 12000, 60000, "O(n log k)", "Comparing the front of every log at each step is slow with many logs. Use a heap of fronts."),
"patch-rollout": ("[[[2] + [1] * N]]", 20000, 150000, "O(cells)", "Are you rescanning the whole grid every minute? Only the newly patched servers can spread."),
"build-order": ("[N, [[i, i + 1] for i in range(N - 1)]]", 20000, 100000, "O((n + d) log n)", "Rescanning for a ready service each time is quadratic. Track how many needs each one has left."),
"cheapest-route": ("[N, [[i, i + 1, 1] for i in range(N - 1)][::-1], 0, N - 1]", 20000, 100000, "O(E log E)", "Are you going over every link again and again? Use a heap, and expand each bank once."),
"rising-quarters": ("[[rnd.randint(0, 10**6) for _ in range(N)]]", 30000, 400000, "O(n log n)", "Your O(n²) idea is a good first answer. To go faster, keep the smallest ending for each length and binary search it."),
"courier-paths": ("[[[0] * 17 for _ in range(17)]]", 1, 1, "O(rows · cols)", "Plain recursion walks every route. Store the count for each cell."),
"fix-the-typo": ("[''.join(rnd.choice('abcd') for _ in range(N)) for _ in range(2)]", 300, 1500, "O(n · m)", "Plain recursion solves the same pairs over and over. Store each answer in a table."),
}
L = ["O(1)", "O(log n)", "O(n)", "O(n log n)", "O(n²)", "O(2ⁿ)"]
def near(a):
    i = L.index(a); lo = max(0, min(i - 2, len(L) - 4)); return a, L[lo:lo + 4]
NM = ("O(n · m)", ["O(n + m)", "O(n · m)", "O(n² · m)", "O(2ⁿ)"])
CELLS = ("O(rows · cols)", ["O(rows + cols)", "O(rows · cols)", "O((rows · cols)²)", "O(2ⁿ)"])
COST = {k: near(v) for k, v in {
"first-repeat-charge":"O(n)","pair-to-balance":"O(n)","login-streak":"O(n)","mirror-handle":"O(n)","zero-triples":"O(n²)","rain-barrel-walls":"O(n)","one-good-trade":"O(n)",
"busiest-stretch":"O(n)","longest-fresh-run":"O(n)","ledger-streaks":"O(n)","few-kinds":"O(n)","bracket-check":"O(n)","next-busier-day":"O(n)","largest-billboard":"O(n)",
"first-at-least":"O(log n)","rotated-ring":"O(log n)","missing-ticket":"O(log n)","reverse-queue":"O(n)","drop-from-end":"O(n)","lru-cache":"O(1)","rolling-rate-limiter":"O(1)",
"org-depth":"O(n)","rows-of-a-tree":"O(n)","valid-index":"O(n)","closest-shared-manager":"O(n)","longest-message-path":"O(n)","maintenance-windows":"O(n log n)","rooms-needed":"O(n log n)","match-orders":"O(n log n)",
"toll-stairs":"O(n)","no-neighbour-ads":"O(n)","read-the-code":"O(n)","rising-quarters":"O(n log n)","robot-vacuum":"O(n)","firewall-rules":"O(n)"}.items()}
COST.update({
"merge-two-logs": ("O(n + m)", ["O(n + m)", "O(n · m)", "O(log n)", "O((n + m)²)"]), "merge-playlists": ("O(n + m)", ["O(n + m)", "O(n · m)", "O(log n)", "O((n + m)²)"]),
"courier-paths": CELLS, "outage-zones": CELLS, "patch-rollout": CELLS, "shared-history": NM, "fix-the-typo": NM, "hidden-mirror": near("O(n²)"), "feature-flags": ("O(n · 2ⁿ)", ["O(n)", "O(n²)", "O(n · 2ⁿ)", "O(n log n)"]),
"fewest-notes": ("O(amount · notes)", ["O(amount)", "O(notes)", "O(amount · notes)", "O(2^notes)"]), "live-leaderboard": ("O(log k) per score", ["O(1) per score", "O(log k) per score", "O(k) per score", "O(n) per score"]),
"versioned-settings": ("O(log n) per get", ["O(1) per get", "O(log n) per get", "O(n) per get", "O(n log n) per get"]), "merge-many-logs": ("O(n log k)", ["O(n)", "O(n log k)", "O(n · k)", "O(n²)"]),
"smallest-batch-limit": ("O(n log(sum))", ["O(n)", "O(log n)", "O(n log(sum))", "O(n · sum)"]), "cheapest-route": ("O(E log E)", ["O(E)", "O(E log E)", "O(V · E)", "O(2ⁿ)"]),
"build-order": ("O((n + d) log n)", ["O(n)", "O((n + d) log n)", "O(n · d)", "O(2ⁿ)"]), "group-scrambled-tags": ("O(n · k log k)", ["O(n)", "O(n · k log k)", "O(n² · k)", "O(2ⁿ)"]),
"top-followed": ("O(n + m log m)", ["O(n)", "O(n + m log m)", "O(n · m)", "O(n²)"]), "expand-template": ("O(output length)", ["O(1)", "O(log n)", "O(output length)", "O(2ⁿ) for every input"]),
"code-morph": ("O(n · L · 26)", ["O(n)", "O(n · L · 26)", "O(n² · L)", "O(26ⁿ)"]),
})
# For these the tests can't tell a full scan from a halving search, so the site asks the learner to check.
# solved step by step in the week's lesson
TAUGHT = {"first-repeat-charge","pair-to-balance","longest-fresh-run","next-busier-day","first-at-least","reverse-queue","org-depth","live-leaderboard","feature-flags","fewest-notes","shared-history"}
SCAN_NOTE = {"first-at-least","rotated-ring","missing-ticket"}
