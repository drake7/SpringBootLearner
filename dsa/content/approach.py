"""The "How to approach a problem" chapter: steps, size table, clues, pattern finder, look-alikes, worked examples, drill.

Text may use `code`. FINDER maps a question id to its options; an option leads to another question or to a PATTERNS key.
Every example's code is run by tests/test_approach.py.
"""
INTRO = """Knowing the patterns and knowing which one to use are two different skills. Most people practise the first and hope for the second. This chapter is about the second.

You don't recognise a pattern by staring at a question until it looks familiar. You ask a fixed set of questions, and the answers rule patterns out until one or two are left. Then you test the one you picked before you write any code."""

# title, minutes in a 35-minute interview, what to do, what to say, how you know you're finished
STEPS = [
 ("Understand the question", "3 min", ["Say the question back in one sentence: what goes in, and what comes out.", "Ask about the things that change the solution: how big is the input, is it sorted, can values repeat, can they be negative, can it be empty?", "Ask what to return when there's no answer, and what to do about ties."],
  "So I get a list of amounts and a target, and I return the length of the shortest stretch that reaches it. Can amounts be negative?", "You could explain the question to someone who hasn't read it."),
 ("Work examples by hand", "3 min", ["Solve the given example on paper. Then make up an awkward one: a single item, all items equal, or no valid answer.", "Watch what you do. If your eye jumps back to an earlier value, that's a lookup. If you slide along a stretch, that's a window."],
  "For 2, 1, 5, 2 with target 7, I can see 5 + 2 at the end, so the answer is 2.", "You have two examples with answers you trust. You'll use them again in step 7."),
 ("Say the slow answer", "2 min", ["Describe the most obvious solution that works, and give its cost. Don't code it.", "This is worth points. It proves you understood the question, and it gives you something to improve."],
  "The direct way tries every start and every end, which is O(n²) stretches.", "You've said a correct method and its cost out loud."),
 ("Find the wasted work", "3 min", ["Ask what the slow answer does more than once. Look at its innermost loop and say what question that loop answers.", "Compare its cost with the size of the input. If it's already fast enough, stop here and code it."],
  "When I move the start by one, I add up nearly the same numbers again. That's the waste.", "You can finish the sentence: \"it's slow because it keeps…\""),
 ("Choose a pattern and test it", "4 min", ["Match the clues and the wasted work to a pattern. The tables and the pattern finder below do this part.", "Say why the pattern is allowed here. Every pattern depends on one condition, such as \"sorted\" or \"no negatives\".", "Try to break it with a tiny example. Two minutes here can save you fifteen."],
  "All amounts are positive, so adding makes the sum bigger and removing makes it smaller. That means a sliding window works.", "You can say the condition the pattern needs, and why this question meets it."),
 ("Plan, then write the code", "14 min", ["Say the plan in three to five lines before you type. Name what each variable means.", "Write the main path first. Leave a comment where an edge case goes, and come back to it.", "Keep talking in short sentences. Silence is hard for an interviewer to score."],
  "`left` is the start of the window, `total` is its sum, and `best` is the shortest one so far.", "The code matches the plan you said."),
 ("Check it and give the cost", "6 min", ["Walk through your code with the small example, writing down each variable as it changes. Read what the code says, not what you meant.", "Then try the awkward example.", "Give time and space, and say where each comes from."],
  "Each index enters and leaves the window once, so it's O(n) time and O(1) space.", "You found your own bugs before the interviewer did."),
]

# input size, slowest cost that is usually fine, patterns that cost that much
SIZES = [
 ("Up to about 10", "O(n!)", "Backtracking over every order"),
 ("Up to about 20", "O(2ⁿ)", "Backtracking over every subset"),
 ("Up to about 500", "O(n³)", "Three nested loops, or a DP table with a loop in each cell"),
 ("Up to about 5,000", "O(n²)", "Every pair, or a DP table over two positions"),
 ("Up to about 1,000,000", "O(n log n) or O(n)", "Sorting, heaps, hashing, two pointers, sliding window, stack"),
 ("A billion or more", "O(log n)", "Binary search, or a formula"),
]
SIZE_NOTE = "This assumes about 100 million simple steps a second, which suits Java. Plain Python loops are often 10 to 50 times slower, so be stricter there. If the size isn't given, ask for it. It's the most useful question you can ask."

# words in the question, pattern key, what to check before trusting it
CLUES = [
 ("\"Duplicate\", \"count\", \"group\", \"seen before\"", "hashing", "Does order not matter, only whether something is there?"),
 ("\"Sorted\" and \"pair\", or \"in place\"", "two-pointers", "Can you say why each move throws away nothing useful?"),
 ("\"Longest\" or \"shortest\" stretch, \"substring\", \"in a row\"", "sliding-window", "Does removing items from the left always help fix a broken window?"),
 ("\"Stretches that add up to exactly k\"", "prefix", "Can values be negative? Then a plain window fails and this one still works."),
 ("\"Next greater\", \"until a warmer day\", brackets, nesting", "stack", "Is the most recent unfinished item always the one you need first?"),
 ("\"Smallest X such that…\", \"minimum speed\", \"largest that still fits\"", "answer", "If X works, does every bigger X work too?"),
 ("\"Top k\", \"k closest\", \"always give me the smallest\"", "heap", "Do you need only the best few, not the full order?"),
 ("\"Overlap\", \"meetings\", \"free time\"", "intervals", "After sorting by start, is it enough to compare neighbours?"),
 ("\"Fewest moves\", \"fewest steps\"", "bfs", "Does every move cost the same?"),
 ("\"Cheapest route\", with different costs", "dijkstra", "Are all costs zero or more?"),
 ("\"Islands\", \"connected\", \"spreads to\"", "flood", "Can you say what a node is and what an edge is?"),
 ("\"Depends on\", \"prerequisite\", \"valid order\"", "topo", "Do the arrows only mean \"this comes first\"?"),
 ("\"All combinations\", \"every way to arrange\", with a small input", "backtracking", "Do you have to list the answers, and not only count them?"),
 ("\"How many ways\", \"most you can earn\", \"fewest coins\"", "dp1", "Does the same smaller question come up again and again?"),
 ("Two strings compared, or a grid where you move only right and down", "dp2", "Do two positions describe everything about where you are?"),
]

# key -> name, lesson id, "it fits because", the check, what to do when the check fails, usual cost
PATTERNS = {
 "hashing": ("Hashing", 1, "You keep asking whether you've seen something, or how many times. A set or map answers that at once.", "Say exactly what the key is and what the value is. If you can't, you don't have the solution yet.", "If you need order as well (next bigger, closest value), sort instead or use a sorted map.", "O(n) time, O(n) space"),
 "two-pointers": ("Two pointers", 2, "The order lets each comparison throw away one value for good.", "Finish this sentence for both moves: \"I can drop this value because…\"", "If sorting would lose the original positions you need, use hashing.", "O(n), plus O(n log n) if you sort first"),
 "sliding-window": ("Sliding window", 3, "You want the best run of neighbours, and the next run shares most of its items with this one.", "Check that a broken window can always be fixed by removing from the left, and that growing can't fix it.", "Negative numbers in a sum break this. Use prefix sums.", "O(n) time"),
 "prefix": ("Prefix sums and a map", "prefix-sums", "The sum of any stretch is one running total minus an earlier one. So you look for an earlier total, which is a lookup.", "Write it down: `total now - total before = target`. The map holds the totals before.", "If you need the longest or shortest stretch with only positive values, a window uses less memory.", "O(n) time, O(n) space"),
 "stack": ("Stack", 4, "The most recent unfinished item is always the first one to be finished.", "Say what each pop means. For \"next greater\", a pop means: this new value is your answer.", "If the oldest item has to leave first, you need a queue. If the smallest does, you need a heap.", "O(n) time, O(n) space"),
 "sorted-search": ("Binary search", 5, "The list is sorted, so one look rules out half of it.", "Turn it into a yes or no question where every no comes before every yes.", "If the list isn't sorted and you search only once, a plain scan is cheaper than sorting.", "O(log n) time"),
 "answer": ("Binary search on the answer", "search-the-answer", "Finding the best value is hard, but checking one value is easy.", "Test the edge: if 7 works, must 8 work? If that isn't always true, you can't use this.", "If bigger values can stop working again, think about DP.", "O(cost of one check · log range)"),
 "linked-list": ("Linked list moves", 6, "You can only reach the next node, so the work is all in moving links.", "Draw three nodes. Save the next link before you overwrite it. Decide whether a dummy head helps.", "If you're allowed extra memory, copying to a list is a fair first answer to say out loud.", "O(n) time, O(1) space"),
 "trees": ("Tree recursion", 7, "A tree is a node with two smaller trees, so the answer for a node comes from its children's answers.", "Say what one call returns for one node, and what an empty spot returns.", "If the question is about levels or rows, go row by row with a queue.", "O(n) time, O(height) space"),
 "heap": ("Heap", 8, "You only ever need the best item, not everything in order.", "Decide what sits on top. To keep the k largest, the smallest of them sits on top, ready to be thrown out.", "If all the data is there from the start and k is large, sorting is simpler.", "O(n log k) time, O(k) space"),
 "intervals": ("Sorted intervals", "merging-intervals", "Once ranges are sorted by start, a range can only clash with what's still open.", "Ask whether ranges that only touch count as overlapping. The answer changes `<` to `<=`.", "If you need how many are open at once, add a heap of end times.", "O(n log n) time"),
 "flood": ("Graph search (BFS or DFS)", 9, "You need everything reachable from a start, and each place only once.", "Name the node, the edge, and when you mark a place as visited.", "If new links keep arriving and you only ask \"are these two connected?\", look up union-find.", "O(nodes + edges)"),
 "bfs": ("Breadth-first search", 9, "BFS reaches everything 1 move away, then 2, then 3. The first time you reach the goal is the shortest way.", "Check that every move costs the same. Then list everything that describes a state, not only the position.", "If moves have different costs, use Dijkstra.", "O(nodes + edges)"),
 "dijkstra": ("Dijkstra", "dijkstra", "You always continue from the cheapest place reached so far, so its cost is final.", "Check that no cost is negative.", "Negative costs need Bellman-Ford. If every cost is the same, BFS is simpler.", "O(E log E) time"),
 "topo": ("Topological sort", "topological-sort", "Something is ready when nothing it needs is left. Take it, and other things become ready.", "Decide which way the arrow points. Then ask what a cycle means in this question.", "If there's no order to respect, it's a plain graph search.", "O(nodes + edges)"),
 "backtracking": ("Backtracking", 10, "You have to produce every answer, so you try each choice, go deeper, and undo it.", "Say the three parts: what you choose at each level, when you stop, and what you undo.", "If only the count or the best value is wanted, look for repeated smaller questions and use DP.", "Often O(2ⁿ) or O(n!)"),
 "greedy": ("Greedy", None, "One choice is always safe, so you never need to go back on it.", "Try to break it with three or four items. Then argue that swapping any other choice for yours never makes the answer worse.", "If you find one counterexample, drop it and use DP.", "Often O(n log n), for the sort"),
 "dp1": ("DP over one position", 11, "The best answer from here depends only on where you are, not on how you got here.", "Finish this sentence: \"`best[i]` is…\" Then write `best[i]` using other entries.", "If one position isn't enough to describe where you are, add a second one.", "O(n · choices) time"),
 "dp2": ("DP over two positions", 12, "Where you are takes two numbers, such as a place in each string or a row and a column.", "Finish this sentence: \"`best[i][j]` is…\" Then fill in the first row and column by hand.", "If one of the two never affects the result, drop it.", "O(n · m) time"),
 "design": ("Combining structures", "lru-idea", "No single structure makes every operation fast, so you use two that point at each other.", "List every method and the cost it needs. Then pick a structure for each, and check that each update keeps both in step.", "If only one method has to be fast, one structure is probably enough.", "Usually O(1) or O(log n) per call"),
}

# pattern key -> the picture in web/viz.js that shows it moving
SHOW = {"hashing": "hash", "two-pointers": "two", "sliding-window": "window", "prefix": "prefix", "stack": "stack", "sorted-search": "binary", "answer": "answer", "linked-list": "list", "trees": "tree", "heap": "heap",
 "intervals": "merge", "flood": "grid", "bfs": "grid", "dijkstra": "dijkstra", "topo": "topo", "backtracking": "back", "greedy": "greedy", "dp1": "coin", "dp2": "lcs", "design": "lru"}
STEP_SHOW = {"Find the wasted work": "waste"}
ALIKE_SHOW = ["winfail", "two", "greedyfail", "repeat", "cheap", "heap"]      # one for each entry in ALIKE

FINDER = {
 "start": ("What are you given?", [("A list or a string", "list"), ("A grid, a map, or things linked to each other", "graph"), ("A tree", "trees"), ("A linked list", "linked-list"), ("Methods to build, such as a cache", "design"), ("Two strings to compare", "dp2")]),
 "list": ("What does the question want?", [("A run of neighbours (substring, stretch, in a row)", "run"), ("A pair, a match, a count or groups", "pair"), ("A position in sorted data, or the smallest value that works", "search"), ("The next bigger or smaller item, or matching brackets", "stack"), ("The top k, or the smallest again and again", "heap"), ("Time ranges that overlap", "intervals"), ("Every possible combination or order, listed out", "backtracking"), ("One best total, or the number of ways", "choices")]),
 "run": ("Is it about an exact sum, or can the values be negative?", [("Yes", "prefix"), ("No, and removing from the left fixes a bad run", "sliding-window")]),
 "pair": ("Is the data sorted, or can you sort it without losing anything you need?", [("Yes", "two-pointers"), ("No, I need the original order or positions", "hashing"), ("I'm counting or grouping, not pairing", "hashing")]),
 "search": ("What are you searching?", [("A sorted list", "sorted-search"), ("A range of possible answers, like speeds or limits", "answer")]),
 "choices": ("You make a choice at each step. Is the choice that looks best now always safe?", [("Yes, and I can argue why", "greedy"), ("No, or I'm not sure", "state"), ("I'm counting ways, so I need all choices", "state")]),
 "state": ("What do you need to know to carry on from the middle?", [("Only my position (or the amount left)", "dp1"), ("Two things, such as a position and the space left", "dp2")]),
 "graph": ("What does the question want?", [("Groups, or everything I can reach", "flood"), ("The fewest moves, where each costs the same", "bfs"), ("The cheapest route, where costs differ", "dijkstra"), ("An order that respects what comes first", "topo"), ("A path that can't reuse a place, or every path", "backtracking"), ("A count or best total, moving only right or down", "dp2")]),
}

# title, what they share, [(pattern key, choose it when)], a small example that separates them
ALIKE = [
 ("Sliding window or prefix sums?", "Both are about a run of neighbours.", [("sliding-window", "you want the longest or shortest run, and removing an item always moves you back toward valid."), ("prefix", "you want an exact sum, or values can be negative.")],
  "Take 3, -2, 5 with a target of 6. A window grows to 3, then 1, then 6. Now change the target to 5. The window reaches 6, which is too big, and drops the 3, which leaves 3. It never sees that the last item alone is 5. Removing a value should make the sum smaller, but removing -2 makes it bigger."),
 ("Two pointers or hashing?", "Both find a pair in one pass.", [("two-pointers", "the list is sorted, or memory must stay O(1)."), ("hashing", "the list isn't sorted and you must return original positions.")],
  "\"Return the two values\" lets you sort. \"Return the two positions\" doesn't, unless you carry the positions along."),
 ("Greedy or DP?", "Both build a best total from choices.", [("greedy", "you can argue that the best-looking choice never hurts later."), ("dp1", "a good choice now can block a better one later.")],
  "Make 6 from notes of 1, 3 and 4. Greedy takes 4, 1, 1, which is three notes. The best is 3 + 3. One small counterexample is enough to rule greedy out."),
 ("Backtracking or DP?", "Both try choices and go deeper.", [("backtracking", "you must list every answer."), ("dp1", "you need only a count or a best value, and the same smaller question keeps coming back.")],
  "\"List all the ways to make 50\" is backtracking. \"How many ways can you make 50?\" is DP."),
 ("BFS, DFS or Dijkstra?", "All three explore a graph.", [("bfs", "you want the fewest moves and every move costs the same."), ("flood", "you only need to visit or count, so BFS and DFS both work."), ("dijkstra", "moves have different costs.")],
  "Going A to C directly costs 10. Going A to B to C costs 2 + 3. BFS picks the direct link because it's one move. Dijkstra picks 5."),
 ("Heap or sorting?", "Both give you the largest or smallest items.", [("heap", "items keep arriving, or k is much smaller than n."), (None, "you have everything at the start and need it all in order. Then sort once.")],
  "The top 10 of a million: a heap holds 10 items, while sorting handles all million. For a list of 50 items, sort and move on."),
]

# worked examples. step: (label, what to ask yourself, the thinking)
EXAMPLES = [
 dict(id="shortest", title="The shortest stretch that reaches a target", tag="A clean match",
  text="You get a list of positive amounts and a `target`. Return the length of the shortest run of neighbours whose sum is at least `target`, or 0 if there isn't one. The list has up to 100,000 items.",
  steps=[
   ("Understand", "What would you ask, and what does the size tell you?", "The question says positive, so I'd confirm that zero and negatives can't appear. With 100,000 items, O(n²) is 10 billion steps. I need O(n log n) or better."),
   ("Example", "Solve 2, 1, 5, 2, 3 with target 7 by hand.", "5 + 2 is 7, so the answer is 2. No single item reaches 7. An awkward case is a target bigger than the whole sum, which gives 0."),
   ("Slow answer", "What's the direct way, and what does it cost?", "Start at each item and add until I reach the target. That's O(n²)."),
   ("Waste", "What gets done more than once?", "Starting at 2, I add 2 + 1 + 5. Starting at 1, I add 1 + 5 again. The second sum is the first one minus 2."),
   ("Pattern", "Which clues do you see, and what could break your choice?", "\"Shortest run of neighbours\" points to a sliding window. The condition is that removing an item always lowers the sum. All amounts are positive, so it does. With negatives I'd have to change plan."),
   ("Plan", "Say it in three lines.", "Add the item on the right. While the sum is at least the target, record the length and remove from the left. At the end, return the best length, or 0."),
   ("Check", "What goes wrong most often here?", "Recording the length in the wrong place. For the longest window you record after fixing it. For the shortest you record while it's still valid, before you shrink it. Each item enters once and leaves once, so it's O(n) time and O(1) space.")],
  java="""int shortest(int[] a, int target) {
    int left = 0, best = Integer.MAX_VALUE;
    long total = 0;
    for (int right = 0; right < a.length; right++) {
        total += a[right];
        while (total >= target) {           // still valid: record, then shrink
            best = Math.min(best, right - left + 1);
            total -= a[left++];
        }
    }
    return best == Integer.MAX_VALUE ? 0 : best;
}""", py="""def shortest(a, target):
    left, total, best = 0, 0, float("inf")
    for right, x in enumerate(a):
        total += x
        while total >= target:          # still valid: record, then shrink
            best = min(best, right - left + 1)
            total -= a[left]
            left += 1
    return 0 if best == float("inf") else best"""),
 dict(id="balanced", title="The longest balanced stretch of results", tag="The first idea fails",
  text="A string has one letter per match: `W` for a win and `L` for a loss. Return the length of the longest stretch with as many wins as losses. The string has up to 100,000 letters.",
  steps=[
   ("Understand", "What's the question in one sentence?", "Find the longest substring where the count of W equals the count of L. If there isn't one, the answer is 0. It's always an even number."),
   ("Example", "Solve `WWLWLL` and `WWW` by hand.", "The first is balanced from end to end, so 6. The second is 0."),
   ("Slow answer", "What's the direct way?", "Check every stretch while counting as I go. That's O(n²), too slow for 100,000."),
   ("First idea", "\"Longest stretch\" suggests a window. Does it hold up?", "Take `WWLWLL`. At `WW` the window is unbalanced. Should I shrink it? If I do, I lose the start of the best answer. A longer window could have fixed it. So shrinking isn't always right, and the window is out."),
   ("New angle", "Can you turn balance into a number?", "Count W as +1 and L as -1. Balanced now means the sum is 0. I'm looking for a stretch with an exact sum, and there are negatives. Both clues point to prefix sums."),
   ("Pattern", "What do you look up?", "A stretch sums to 0 when the running total is the same before and after it. So for each total I store the first place I saw it. When it comes back, the stretch between is balanced."),
   ("Check", "Which edge case breaks a first draft?", "A stretch that starts at the first letter. Its \"total before\" is 0, at a position before the string. So the map starts with 0 at position -1. Keep only the first position for each total, because an earlier start is longer. O(n) time and O(n) space.")],
  java="""int longestBalanced(String s) {
    Map<Integer, Integer> first = new HashMap<>();
    first.put(0, -1);                       // total 0, before the string starts
    int total = 0, best = 0;
    for (int i = 0; i < s.length(); i++) {
        total += s.charAt(i) == 'W' ? 1 : -1;
        Integer seen = first.putIfAbsent(total, i);     // keeps the earliest
        if (seen != null) best = Math.max(best, i - seen);
    }
    return best;
}""", py="""def longest_balanced(s):
    first = {0: -1}                     # total 0, before the string starts
    total = best = 0
    for i, c in enumerate(s):
        total += 1 if c == "W" else -1
        if total in first:
            best = max(best, i - first[total])
        else:
            first[total] = i            # keep the earliest
    return best"""),
 dict(id="pump", title="The slowest pump that finishes in time", tag="The pattern is hidden",
  text="Tanks hold different numbers of litres. A pump empties `rate` litres an hour and works on one tank at a time. If a tank is finished early, the pump waits for the next hour. Return the smallest whole `rate` that empties every tank within `hours`. There are up to 10,000 tanks of up to a billion litres, and `hours` is at least the number of tanks.",
  steps=[
   ("Understand", "What makes this question odd?", "I'm not looking for something in the list. I'm looking for a number, the rate, that isn't in the input at all."),
   ("Example", "Solve tanks 3, 6, 7, 11 with 8 hours by hand.", "At rate 4 the tanks take 1, 2, 2 and 3 hours, which is 8. At rate 3 they take 1, 2, 3 and 4, which is 10. So the answer is 4."),
   ("Slow answer", "What did you just do by hand?", "I guessed a rate and checked it. So the slow answer tries 1, 2, 3 and so on. The rate could be as high as a billion, so that's far too many checks."),
   ("Waste", "What does one failed check tell you?", "If rate 3 is too slow, then 1 and 2 are too slow as well. Checking them is wasted work."),
   ("Pattern", "Which pattern throws away a whole side at once?", "Binary search, on the answer. The condition is that once a rate works, every faster rate works. It does: a faster pump never needs more hours. So the rates go no, no, no, yes, yes, and I want the first yes."),
   ("Plan", "What's the range, and how do you check one rate?", "The lowest rate is 1. The highest I'd ever need is the biggest tank, because then every tank takes one hour. To check a rate, add up each tank divided by the rate, rounded up."),
   ("Check", "What can go wrong?", "Rounding down in place of up, and the hour count overflowing an int in Java. About 30 checks of 10,000 tanks is 300,000 steps. That's O(n log(biggest tank)) time and O(1) space.")],
  java="""int slowestRate(int[] tanks, int hours) {
    int lo = 1, hi = Arrays.stream(tanks).max().getAsInt();
    while (lo < hi) {
        int rate = lo + (hi - lo) / 2;
        long need = 0;
        for (int t : tanks) need += (t - 1) / rate + 1;     // rounds up
        if (need <= hours) hi = rate;       // works, maybe slower works too
        else lo = rate + 1;                 // too slow
    }
    return lo;
}""", py="""def slowest_rate(tanks, hours):
    lo, hi = 1, max(tanks)
    while lo < hi:
        rate = (lo + hi) // 2
        need = sum((t - 1) // rate + 1 for t in tanks)      # rounds up
        if need <= hours:
            hi = rate                   # works, maybe slower works too
        else:
            lo = rate + 1               # too slow
    return lo"""),
 dict(id="lock", title="The fewest turns to open a lock", tag="A graph in disguise",
  text="A lock has three dials, each from 0 to 9. One turn moves one dial up or down by one, and 9 is next to 0. It starts at `000`. Some codes are `jammed`, and the lock breaks if you ever show one. Return the fewest turns to reach `goal`, or -1 if you can't.",
  steps=[
   ("Understand", "What describes the situation at any moment?", "Only the three digits showing. That's the state. There are 1,000 of them, which is tiny."),
   ("Example", "Solve goal `012` with nothing jammed.", "One turn on the second dial and two on the third, so 3. For `009` the answer is 1, because 9 is next to 0."),
   ("Slow answer", "What if you ignore jammed codes?", "Then I could add up the distance for each dial. Jammed codes can force a detour, so that formula fails. I have to explore."),
   ("Pattern", "Where's the graph?", "Each code is a node. A turn is an edge, and every code has six neighbours. \"Fewest turns\" is the shortest path where every edge costs 1, so it's BFS. Nothing in the question says graph. The clue is \"fewest moves\" between states."),
   ("Test it", "Why not DFS?", "DFS would find some way to open the lock, but not the shortest. BFS reaches all codes 1 turn away before any that are 2 away."),
   ("Plan", "What do you keep, and when do you mark a code as visited?", "A queue of codes and a set of visited ones. I put the jammed codes in the visited set at the start, so I never step on them. I mark a code when I add it to the queue."),
   ("Check", "Which edge cases matter?", "The start is jammed: return -1. The goal is already `000`: return 0. The work is 1,000 codes times 6 neighbours.")],
  java="""int fewestTurns(Set<String> jammed, String goal) {
    Set<String> seen = new HashSet<>(jammed);       // never step on these
    if (!seen.add("000")) return -1;
    Queue<String> queue = new ArrayDeque<>(List.of("000"));
    for (int turns = 0; !queue.isEmpty(); turns++) {
        for (int k = queue.size(); k > 0; k--) {    // one layer
            String code = queue.poll();
            if (code.equals(goal)) return turns;
            for (int i = 0; i < 3; i++)
                for (int step : new int[]{1, 9}) {  // 9 is one down
                    char[] c = code.toCharArray();
                    c[i] = (char) ('0' + (c[i] - '0' + step) % 10);
                    String next = new String(c);
                    if (seen.add(next)) queue.add(next);
                }
        }
    }
    return -1;
}""", py="""from collections import deque

def fewest_turns(jammed, goal):
    seen = set(jammed)                  # never step on these
    if "000" in seen:
        return -1
    seen.add("000")
    queue = deque([("000", 0)])
    while queue:
        code, turns = queue.popleft()
        if code == goal:
            return turns
        for i in range(3):
            for step in (1, 9):         # 9 is one down
                digit = str((int(code[i]) + step) % 10)
                nxt = code[:i] + digit + code[i + 1:]
                if nxt not in seen:
                    seen.add(nxt)
                    queue.append((nxt, turns + 1))
    return -1"""),
 dict(id="shifts", title="The most points when tasks need rest", tag="Greedy looks right",
  text="Tasks come in order. Task `i` gives `points[i]`, but if you do it you must skip the next `rest[i]` tasks. You can also skip any task. Return the most points you can get. There are up to 100,000 tasks.",
  steps=[
   ("Understand", "What do you decide, and what does it cost you?", "At each task I choose to do it or skip it. Doing it can block tasks I'd like later."),
   ("Example", "Solve points 5, 4, 4 with rest 2, 0, 0.", "Doing the first gives 5 and blocks the rest. Skipping it gives 4 + 4 = 8. The answer is 8."),
   ("First idea", "Would \"take the biggest first\" work?", "The example just broke it. The biggest is 5, and taking it is wrong. So greedy is out, and it took ten seconds to find out."),
   ("Slow answer", "What's the direct way now?", "Try both choices at every task. That doubles each time, so it's O(2ⁿ)."),
   ("Waste", "What repeats?", "However I got to task 7, the best I can do from task 7 onward is the same. The slow way works it out again for every route that reaches it."),
   ("Pattern", "What do you need to know to carry on from the middle?", "Only which task I'm at. One position means DP over one position. `best[i]` is the most points I can get from task i to the end."),
   ("Plan", "Write `best[i]` using other entries.", "Skip it: `best[i + 1]`. Do it: `points[i]` plus `best[i + 1 + rest[i]]`. Take the larger. Both use later entries, so I fill the table from the end."),
   ("Check", "What goes past the end?", "`i + 1 + rest[i]` can be larger than n, so I cap it at n, where the best is 0. On the example, best is 4, then 8, then max(8, 5) = 8. Each task takes one step, so it's O(n) time and O(n) space.")],
  java="""long mostPoints(int[] points, int[] rest) {
    int n = points.length;
    long[] best = new long[n + 1];                  // best[n] = 0: nothing left
    for (int i = n - 1; i >= 0; i--) {
        int next = (int) Math.min(n, (long) i + 1 + rest[i]);
        best[i] = Math.max(best[i + 1], points[i] + best[next]);
    }
    return best[0];
}""", py="""def most_points(points, rest):
    n = len(points)
    best = [0] * (n + 1)                # best[n] = 0: nothing left
    for i in range(n - 1, -1, -1):
        nxt = min(n, i + 1 + rest[i])
        best[i] = max(best[i + 1], points[i] + best[nxt])
    return best[0]"""),
]

STUCK = [
 ("Make it smaller.", "Solve it for one item, then two, then three. What did you do to go from two to three? That's often the loop or the recursion."),
 ("Solve an easier version.", "Drop one rule. What if the list were sorted, had no duplicates, or had only two types? Solve that, then add the rule back."),
 ("Ask what you'd love to know.", "\"If I already knew the biggest value to my left, this would be easy.\" Now work out how to have that ready."),
 ("Sort it, in your head.", "Would sorting help? It costs O(n log n), which is nearly always affordable."),
 ("Run through the structures.", "For each of set, map, stack, queue and heap, ask what it would give you here. It takes a minute and often shakes something loose."),
 ("Go from the other end.", "Work right to left, start at the goal, or count what you don't want and subtract."),
 ("Say where you are.", "In an interview: \"I have an O(n²) answer. The slow part is finding the previous smaller value, and I'm looking for a way to get that faster.\" This invites a useful hint. Silence doesn't."),
]

HABITS = [
 "Before you type anything, write down the pattern you expect and the clue that told you. Check it after you solve the problem. A wrong guess teaches you more than a right one.",
 "Give yourself 15 to 20 minutes before you open a hint. Take one hint, then try again.",
 "If you had to read the answer, close it and write the solution from a blank page. Do it again the next day.",
 "After each problem, write one line in its Notes tab: \"I should have seen ___ because the question said ___.\" Read those lines before a mock.",
 "Mix the patterns once you know a few. Ten window problems in a row train your typing. The recaps and mocks train your choosing.",
]

# question, options (pattern keys), answer, why
DRILL = [
 ("Every hour a sensor logs a temperature. Return the length of the longest run of hours where the highest and lowest differ by at most 5.", ["sliding-window", "prefix", "dp1", "sorted-search"], "sliding-window", "Longest run of neighbours, and removing hours never widens the gap. You'd also need the window's highest and lowest, but the pattern is still a window."),
 ("Daily profit can be negative. Return how many stretches of days add up to exactly 0.", ["sliding-window", "prefix", "heap", "greedy"], "prefix", "An exact sum with negatives rules out the window. Count earlier running totals that match the current one."),
 ("Return the positions of two parts, in an unsorted list, whose weights add up to exactly 90.", ["two-pointers", "hashing", "sorted-search", "backtracking"], "hashing", "The list is unsorted and you need the original positions. For each weight, look up 90 minus it."),
 ("A ferry makes at most 12 trips and loads boxes in order. What's the smallest capacity that moves them all?", ["greedy", "dp1", "answer", "heap"], "answer", "If a capacity works, every bigger one works. Checking one capacity is a simple pass, so binary search the capacity."),
 ("On a chess board, what's the fewest moves for a knight to get from one square to another?", ["backtracking", "bfs", "dijkstra", "dp2"], "bfs", "Squares are nodes and knight moves are edges. Each move costs the same, so BFS."),
 ("A train passes stations in order. For each station, return the next one that has more people waiting.", ["stack", "heap", "sliding-window", "hashing"], "stack", "\"Next one with more\" is next greater item. Stations wait on a stack until a bigger one answers them."),
 ("A 10-character password is missing 3 letters. List every possible password.", ["dp1", "backtracking", "hashing", "greedy"], "backtracking", "You have to list them all, so choose a letter, continue, and undo."),
 ("Return how many different ways you can tile a 2 by 50 floor with 1 by 2 tiles.", ["backtracking", "dp1", "greedy", "two-pointers"], "dp1", "Only the count is wanted, and the same smaller floor comes up again and again. Listing them would take billions of steps."),
 ("One room, many talks with start and end times. Return the most talks you can hold.", ["dp2", "greedy", "bfs", "prefix"], "greedy", "Always take the talk that ends first. It leaves the most room for the rest, so swapping it for any other talk never helps."),
 ("Data packets arrive out of order. After each one, return the median so far.", ["heap", "sorted-search", "stack", "prefix"], "heap", "You only need the middle, not the full order. Two heaps, one for each half, keep it on top."),
 ("Some libraries need others to be compiled first. Return whether everything can be compiled.", ["flood", "topo", "dijkstra", "heap"], "topo", "\"Needs first\" is an order. If the sort can't take every library, there's a cycle."),
 ("You have a bag that holds 20 kg, and items with a weight and a value. You can't split items. Return the most value you can carry.", ["greedy", "dp2", "two-pointers", "answer"], "dp2", "To carry on you need two things: which item you're at and how much space is left. Taking the best value per kilo first can leave space you can't fill."),
]
assert set(SHOW) == set(PATTERNS) and len(ALIKE) == len(ALIKE_SHOW)
assert all(k in PATTERNS for _, k, _ in CLUES) and all(t in PATTERNS or t in FINDER for _, o in FINDER.values() for _, t in o)
assert all(a in o and len(set(o)) == 4 and set(o) <= set(PATTERNS) for _, o, a, _ in DRILL)
APPROACH = dict(intro=INTRO.split("\n\n"), steps=[dict(title=t, min=m, do=d, say=s, done=x, viz=STEP_SHOW.get(t)) for t, m, d, s, x in STEPS], sizes=SIZES, sizeNote=SIZE_NOTE, clues=CLUES,
    patterns={k: dict(name=n, lesson=l, fits=f, check=c, fail=x, cost=o) for k, (n, l, f, c, x, o) in PATTERNS.items()}, finder=FINDER, alike=[[*a, v] for a, v in zip(ALIKE, ALIKE_SHOW)], show=SHOW, examples=EXAMPLES, stuck=STUCK, habits=HABITS, drill=DRILL)
