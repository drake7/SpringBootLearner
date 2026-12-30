"""Depth for the 12 pattern lessons, six shorter idea lessons, and extra recap questions.

WORK:  week -> steps from a slow idea to a good one. A step is text, or (text, java, python).
TOOLS: week -> the library calls you need, per language.
CHECK: week -> [question, options, index of the answer, why]. All must be answered right to finish the lesson.
"""
WORK = {
1: ["Take this question: do any two people in a list share a birthday?",
 ("The direct way compares everyone with everyone. For 1,000 people that's about 500,000 comparisons, and for 100,000 it's 5 billion. Doubling the list makes it four times slower, so it's O(n²).",
  "for (int i = 0; i < n; i++)\n    for (int j = i + 1; j < n; j++)\n        if (days[i] == days[j]) return true;", "for i in range(n):\n    for j in range(i + 1, n):\n        if days[i] == days[j]:\n            return True"),
 "Now ask what the inner loop is for. It only answers one question: \"have I seen this day before?\" You ask it again and again, and you throw the answer away each time.",
 ("Keep the answers in a set, and the inner loop disappears. Each person costs one lookup, so 100,000 people take about 100,000 steps. That's O(n) time, paid for with O(n) memory.",
  "Set<Integer> seen = new HashSet<>();\nfor (int d : days)\n    if (!seen.add(d)) return true;\nreturn false;", "seen = set()\nfor d in days:\n    if d in seen:\n        return True\n    seen.add(d)\nreturn False"),
 "That's the whole habit: write the slow version, find the question the inner loop keeps asking, and pick a structure that answers it at once. As a rough guide, 100 million simple steps take about a second. So O(n²) is fine for 1,000 items and hopeless for 1,000,000."],
2: ["Question: in the sorted list 1, 3, 4, 7, 9, is there a pair that adds up to 11?",
 "Trying every pair is O(n²) and ignores that the list is sorted. A map would be O(n) but uses extra memory. Can the order help instead?",
 "Add the two ends: 1 + 9 = 10, which is too small. 9 is the largest partner that 1 could ever have. So 1 can't be part of any answer, and one comparison has ruled out every pair with 1 in it.",
 "Drop 1 and look at 3 + 9 = 12. Too big. 3 is now the smallest partner left for 9, so 9 is out as well. Then 3 + 7 = 10 is too small, and 4 + 7 = 11 is the answer.",
 "Each step removes one value for good, so there are at most n steps. If an interviewer asks \"how do you know you didn't skip the answer?\", that rule-out argument is your reply."],
3: ["Question: what's the longest stretch of `abcabdeb` with no repeated letter?",
 "The slow way starts at every position and extends until it hits a repeat. From the first letter it reads a, b, c, then hits a. Then it starts again from b and re-reads b and c, which it already knew were fine.",
 "Instead of starting again, keep the stretch and slide it. When the second `a` arrives, only the part up to the first `a` has to go. Everything after it is still free of repeats.",
 "So there are two edges. The right edge takes in one new letter each step. The left edge moves only when the window breaks the rule, and only far enough to fix it.",
 "Neither edge ever goes back, so together they move at most 2n times. That's why a loop inside a loop can still be O(n) here."],
4: ["Question: for each day's order count in 5, 3, 4, 8, how many days until a busier one?",
 "The slow way scans ahead from every day. Day 0 looks at 3, 4 and 8, and day 1 looks at 4. On a long falling list every scan goes to the end, so it's O(n²).",
 "Turn it round. Don't ask each day to look ahead. Let each new day answer the earlier days that are waiting.",
 "Day 0 (5) waits. Day 1 (3) can't answer it, so it waits too. Day 2 (4) beats 3, so day 1 is answered, but 5 still waits. Day 3 (8) beats 4 and then 5, and answers both.",
 "The most recent waiting day is always the smallest, so it's always the first to be answered. Last in, first out is a stack. Each day goes on once and comes off once, which gives O(n)."],
5: ["Question: in the sorted list 2, 5, 5, 9, 12, 16, where's the first value of at least 10?",
 "Reading from the left works but is O(n). Turn the question into yes or no instead: \"is this value at least 10?\" The answers are no, no, no, no, yes, yes. All the nos come first.",
 "Check the middle. If it's a no, so is everything before it, and half the list is gone. If it's a yes, the first yes is here or earlier, and the other half is gone.",
 "Keep two marks. Everything before lo is a known no, and everything from hi on is a known yes. When lo and hi meet, there's nothing unknown left, and that spot is the first yes.",
 "Halving is powerful: a million values take about 20 checks, and a billion take about 30. When you see a no-to-yes line anywhere, even on a range of possible answers, you can use this."],
6: ["Question: turn 4 → 8 → 15 into 15 → 8 → 4 without a second list.",
 "You could copy the values into an array and write them back in reverse. That's O(n) memory, and the interviewer will ask you to do it by moving links.",
 "Take node 8. It should point back to 4 instead of on to 15. But if you change its link straight away, you lose the only way to reach 15.",
 "So hold three things: prev (4), cur (8) and nxt (15). Save nxt, point cur at prev, then move prev and cur along by one.",
 "When cur falls off the end, prev is on the last node, which is the new head. Always trace a list of one node and an empty list as well. The same four lines handle both."],
7: ["Question: how many levels does a tree have?",
 "Trying to see the whole tree at once is what makes trees feel hard. Stand on one node and pretend your two children can already answer the question for their own part.",
 "If the left child says 2 and the right child says 3, your answer is 1 + 3 = 4. That's the combining step, and it's one line.",
 "Someone has to answer without asking anyone else. An empty spot has 0 levels. That's the base case.",
 "Those two facts are the full solution. Each node is visited once, so it's O(n). The computer keeps one paused call for each level, so memory is O(height). For most tree questions you only change what's returned and how it's combined."],
8: ["Question: a million scores arrive one at a time. What's the 3rd highest at any moment?",
 "Sorting after each arrival costs far too much. Keeping one sorted list is better, but inserting into the middle still shifts everything after it.",
 "Notice how little you need. If three scores are already better than 40, then 40 can never matter again. So only three scores are worth keeping.",
 "Of those three, the one you look at most is the smallest. It's the current 3rd highest, and it's the one to throw out when a better score arrives.",
 "A min-heap keeps the smallest on top and costs O(log k) to update. With k = 3 that's almost nothing, however long the stream is."],
9: ["Question: what's the fewest moves from one corner of a maze to the other?",
 "First name the parts. Each open square is a node. Two squares that touch are joined by an edge. Now it's a standard question: the shortest path when every edge costs the same.",
 "Going deep (DFS) finds a route, but maybe a long one. You'd have to try every route to be sure which is shortest.",
 "Going wide (BFS) visits everything 1 move away, then everything 2 moves away, and so on. So the first time you reach the goal, no shorter way can exist.",
 "A queue gives that order. Mark a square when you add it to the queue. If you wait until you take it out, its neighbours can add it again and again. Every square and edge is handled once, so the cost is O(nodes + edges)."],
10: ["Question: list every set of toppings you can order from cheese, ham and olives.",
 "With three toppings you could write three nested loops. With n toppings you can't write n loops, so let recursion do it, with one level per topping.",
 "At each level there are two choices: leave it out or put it in. After the last topping, the plate is one finished answer.",
 "There's only one plate, shared by every branch. So after exploring \"with ham\", take the ham off before you try anything else. That's the undo step, and forgetting it is the most common bug.",
 "Three yes-or-no choices give 8 plates, and n choices give 2ⁿ. You can't avoid that when you must list them all. You can stop early on a branch that already breaks a rule."],
11: ["Question: with notes of 1, 3 and 4, what's the fewest that make 6?",
 "Taking the largest note first gives 4 + 1 + 1, which is three notes. But 3 + 3 is two. Being greedy fails, so you need to consider the options.",
 "Think about the last note you hand over. It's a 1, a 3 or a 4. That leaves 5, 3 or 2 to make. If you knew the best answer for those, you'd take the smallest and add one.",
 "Written as plain recursion, the amount 2 is solved again and again in different branches. There are only 7 different amounts from 0 to 6, so store each answer the first time.",
 "Fill them from 0 upwards: 0, 1, 2, 1, 1, 2, 2. The answer for 6 is 2. The cost is the number of amounts times the number of notes, instead of a tree that explodes."],
12: ["Question: how long is the longest sequence shared by `clock` and `lock`?",
 "One position isn't enough to describe where you are, because you could be at any point in each word. So the state is a pair: how many letters of the first, and how many of the second.",
 "Look at the last letter of each. If they match, use them both, and add 1 to the answer for both words without that letter.",
 "If they differ, at least one of them isn't used. Try leaving out the last letter of the first word, then of the second, and keep the better result.",
 "Each cell needs only the cell above, the cell to the left and the diagonal. Fill the table row by row and those three are always ready. For lengths n and m, that's n × m cells with a tiny amount of work in each."],
}
TOOLS = {
1: ("Set<Integer> s = new HashSet<>();\ns.add(x);              // false if already there\ns.contains(x);\nMap<String, Integer> m = new HashMap<>();\nm.put(k, v);\nm.getOrDefault(k, 0);\nm.merge(k, 1, Integer::sum);          // count\nm.computeIfAbsent(k, z -> new ArrayList<>()).add(v);",
    "s = set()\ns.add(x)\nx in s\nm = {}\nm[k] = v\nm.get(k, 0)\nm[k] = m.get(k, 0) + 1              # count\nm.setdefault(k, []).append(v)"),
2: ("Arrays.sort(a);                    // O(n log n)\nchar c = s.charAt(i);\nCharacter.isLetterOrDigit(c);\nCharacter.toLowerCase(c);\nint[] out = new int[n];", "a.sort()          # in place\nb = sorted(a)     # new list\ns[i].isalnum()\ns[i].lower()\na[::-1]           # reversed copy"),
3: ("map.merge(x, 1, Integer::sum);     // enters\nif (map.merge(y, -1, Integer::sum) == 0)\n    map.remove(y);                 // leaves\nDeque<Integer> q = new ArrayDeque<>();\nq.addLast(t);\nq.pollFirst();", "count[x] = count.get(x, 0) + 1      # enters\ncount[y] -= 1                       # leaves\nif count[y] == 0:\n    del count[y]\nfrom collections import deque\nq.append(t)\nq.popleft()"),
4: ("Deque<Integer> st = new ArrayDeque<>();  // not Stack\nst.push(x);\nst.pop();\nst.peek();\nst.isEmpty();\nStringBuilder sb = new StringBuilder();\nsb.append(c);", "st = []\nst.append(x)\nst.pop()\nst[-1]            # top\nif st: ...        # not empty\n\"\".join(parts)"),
5: ("int mid = lo + (hi - lo) / 2;      // no overflow\nArrays.binarySearch(a, x);\n// if x is missing it returns -(place) - 1", "mid = (lo + hi) // 2\nfrom bisect import bisect_left, bisect_right\nbisect_left(a, x)    # first place >= x\nbisect_right(a, x)   # first place > x"),
6: ("ListNode dummy = new ListNode(0);\ndummy.next = head;\nwhile (cur != null) cur = cur.next;\n// this keeps insertion or use order for you:\nnew LinkedHashMap<>();", "dummy = ListNode(0, head)\nwhile cur:\n    cur = cur.next\n# this keeps order and can move keys:\nfrom collections import OrderedDict"),
7: ("if (node == null) return 0;\nDeque<TreeNode> q = new ArrayDeque<>();\nq.add(root);\nq.poll();\nint size = q.size();               // one row", "if not node:\n    return 0\nq = deque([root])\nq.popleft()\nfor _ in range(len(q)): ...    # one row"),
8: ("PriorityQueue<Integer> min = new PriorityQueue<>();\nnew PriorityQueue<>(Comparator.reverseOrder());  // max\nnew PriorityQueue<int[]>((x, y) -> Integer.compare(x[0], y[0]));\nmin.add(x);\nmin.peek();\nmin.poll();\nArrays.sort(iv, (x, y) -> Integer.compare(x[0], y[0]));", "import heapq\nheapq.heappush(h, x)\nheapq.heappop(h)\nh[0]                      # smallest\nheapq.heappush(h, -x)     # max-heap trick\nheapq.heapify(h)          # O(n)\niv.sort()                 # by start, then end"),
9: ("List<List<Integer>> g = new ArrayList<>();\nfor (int i = 0; i < n; i++) g.add(new ArrayList<>());\ng.get(a).add(b);\nint[][] moves = {{1,0},{-1,0},{0,1},{0,-1}};\nboolean[] seen = new boolean[n];", "g = [[] for _ in range(n)]\ng[a].append(b)\nfor dr, dc in ((1,0),(-1,0),(0,1),(0,-1)): ...\nseen = {start}\nq = deque([start])"),
10: ("path.add(x);\npath.remove(path.size() - 1);      // by position\nout.add(new ArrayList<>(path));    // copy", "path.append(x)\npath.pop()\nout.append(path[:])     # copy"),
11: ("int[] best = new int[n + 1];\nArrays.fill(best, INF);\nMath.min(a, b);\nMap<Integer, Integer> memo = new HashMap<>();", "best = [INF] * (n + 1)\nfrom functools import cache\n@cache                   # quick memo\ndef f(i): ..."),
12: ("int[][] t = new int[n + 1][m + 1];   // starts at 0\nMath.min(a, Math.min(b, c));\ns.charAt(i - 1);                     // row i is letter i-1", "t = [[0] * (m + 1) for _ in range(n + 1)]\nmin(a, b, c)\ns[i - 1]                 # row i is letter i-1"),
}
CHECK = {
1: [["You double the size of the input. What happens to an O(n²) solution?", ["It takes about twice as long", "It takes about four times as long", "It takes one more step"], 1, "The work grows with the square: twice the input means 2 × 2 times the work."],
    ["You need to know how many times each word appears. What should you use?", ["A set of words", "A map from word to count", "A map from position to word"], 1, "A set only remembers whether a word was there. A map can hold the count."],
    ["For a pair that adds up to a target, why check the map before adding the current number?", ["So a number can't pair with itself", "Because adding is slower than checking", "So the map stays sorted"], 0, "With target 6 and a single 3, adding first would match that 3 with itself."]],
2: [["The list is sorted and a[l] + a[r] is too big. What do you do?", ["Move l right", "Move r left", "Move both inward"], 1, "a[l] is the smallest partner left. If that's still too big, a[r] can't work with anything."],
    ["When does the inward sweep for a pair stop working?", ["When the list has duplicates", "When the list isn't sorted", "When it has negative numbers"], 1, "Without order, a sum that's too big tells you nothing about which side to drop."],
    ["Sorting first and then sweeping costs how much in total?", ["O(n)", "O(n log n)", "O(n²)"], 1, "The sweep is O(n), but sorting costs O(n log n), and the larger part wins."]],
3: [["When does the left edge move?", ["Every time the right edge moves", "Only when the window breaks the rule", "When the window reaches half the list"], 1, "It moves just far enough to make the window valid again."],
    ["Values can be negative and you need stretches that sum to exactly k. What fits?", ["A growing and shrinking window", "Running totals and a map", "Two pointers from the ends"], 1, "With negatives, growing the window can lower the sum, so shrinking isn't a safe fix."],
    ["The window code has a while inside a for. Why is it still O(n)?", ["Each item enters and leaves at most once", "The while loop runs only one time", "The window has a fixed size"], 0, "Count the total moves, not the loops: at most n in and n out."]],
4: [["Which task needs the most recent unfinished item?", ["Matching brackets", "Finding the largest number", "Merging two sorted lists"], 0, "A closing bracket always belongs to the latest one still open."],
    ["To find the next greater value, what does the stack hold?", ["Every value seen so far", "Positions still waiting for an answer", "The largest value of each window"], 1, "Once something bigger arrives, the waiting positions it beats are answered and removed."],
    ["Why store positions on the stack and not values?", ["Positions use less memory", "You can work out the distance and look up the value", "Values can't be compared"], 1, "From a position you can always get the value, but not the other way round."]],
5: [["The middle value is a no. Which update is right?", ["lo = mid", "lo = mid + 1", "hi = mid - 1"], 1, "mid is ruled out too. With lo = mid, a range of two could loop forever."],
    ["About how many checks does a sorted list of a million values need?", ["20", "1,000", "500,000"], 0, "Halving a million about 20 times leaves one."],
    ["Which question lets you binary search the answer?", ["The smallest speed that finishes on time", "The number of different speeds", "The average speed so far"], 0, "If a speed works, every faster one does too, so the answers go from no to yes once."]],
6: [["What must you do before cur.next = prev?", ["Save cur.next", "Set prev to null", "Check that cur is the head"], 0, "That link is your only way to reach the rest of the list."],
    ["What does a dummy node in front save you from?", ["Using extra memory", "Treating the head as a special case", "Visiting every node"], 1, "Removing or adding at the head becomes the same as anywhere else."],
    ["How do you find the middle of a list in one pass?", ["Two pointers, one moving twice as fast", "Count the nodes in a map", "Reverse the list first"], 0, "When the fast one reaches the end, the slow one is halfway."]],
7: [["In a recursive tree function, what do you write first?", ["What an empty tree returns", "The loop over children", "The final print"], 0, "The empty case stops the recursion and is often the number the rest builds on."],
    ["Why isn't it enough to compare each node with its two children to check a search tree?", ["Children may be missing", "A deeper node can break a limit set higher up", "Values may be negative"], 1, "A node far down on the left still has to be smaller than the root."],
    ["You need the values row by row. What do you use?", ["A queue", "A stack", "A sorted list"], 0, "First in, first out keeps each row together."]],
8: [["You want the 10 largest of a million values. Which heap?", ["A max-heap of all the values", "A min-heap that holds 10", "A min-heap of all the values"], 1, "Its top is the weakest of the best 10, ready to be thrown out."],
    ["What's the first step in most interval problems?", ["Sort by start", "Sort by length", "Put them in a map"], 0, "Then each one only has to be compared with what came just before it."],
    ["What does reading the top of a heap cost?", ["O(1)", "O(log n)", "O(n)"], 0, "It's always at the front. Only adding and removing cost O(log n)."]],
9: [["Every move costs the same and you want the fewest. What do you use?", ["DFS", "BFS", "Backtracking"], 1, "BFS reaches everything at distance 1 before anything at distance 2."],
    ["When do you mark a node as seen in BFS?", ["When you add it to the queue", "When you take it out", "After visiting its neighbours"], 0, "Otherwise several neighbours can each add it before it comes out."],
    ["What does BFS cost on a graph?", ["O(nodes + edges)", "O(nodes × edges)", "O(edges²)"], 0, "Each node comes out once, and each edge is looked at from its ends."]],
10: [["Why save a copy of the path?", ["The same list keeps changing afterwards", "Copies are faster to read", "Recursion needs a new list"], 0, "Without a copy, every saved answer ends up as the same, empty list."],
    ["10 yes-or-no choices give how many combinations?", ["20", "100", "1,024"], 2, "2 × 2, ten times over."],
    ["What makes backtracking faster in practice?", ["Stopping as soon as a partial answer breaks a rule", "Using a queue instead of recursion", "Sorting the finished answers"], 0, "Cutting a branch early removes everything beneath it."]],
11: [["What should you write down before any DP code?", ["What best[i] means, in words", "The size of the array", "The loop order"], 0, "If the meaning is clear, the rule and starting values usually follow."],
    ["Why does plain recursion get slow on these problems?", ["Function calls are slow", "It solves the same smaller problem many times", "It uses too many variables"], 1, "Storing each answer once turns an exploding tree into a short list."],
    ["best[i] only needs best[i-1] and best[i-2]. What can you improve?", ["Memory, down to O(1)", "Time, down to O(log n)", "Nothing"], 0, "Two variables can replace the whole array."]],
12: [["Why add an extra first row and column?", ["For the empty string", "To make the table square", "To hold the answer"], 0, "They're the starting answers that every other cell builds on."],
    ["In the edit table, what does moving down from the cell above mean?", ["Inserting a letter", "Deleting a letter from the first word", "The letters match"], 1, "You've used one more letter of the first word and none of the second."],
    ["Where's the final answer for two whole strings?", ["The top-left cell", "The bottom-right cell", "The largest cell anywhere"], 1, "It covers every letter of both strings."]],
}
def I(id, week, before, title, idea, py, java, traps, say, viz, check):
    return dict(id=id, week=week, before=before, title=title, idea=idea.strip().split("\n\n"), py=py.strip("\n"), java=java.strip("\n"), traps=traps, say=say, viz=viz, check=check)
IDEAS = [
I("prefix-sums", 3, "ledger-streaks", "Running totals", """
You need this for today's problem. Keep a running total as you walk the list. The sum of any stretch is the total at its end minus the total just before it starts.

So "which stretches ending here add up to k?" becomes "how many earlier totals equal my total minus k?". That's a map lookup.

One detail matters: before you read anything, the total is 0. Put that 0 in the map first, or you'll miss stretches that begin at the very start.
""", """
seen, total, count = {0: 1}, 0, 0
for x in nums:
    total += x
    count += seen.get(total - k, 0)
    seen[total] = seen.get(total, 0) + 1
""", """
Map<Integer, Integer> seen = new HashMap<>();
seen.put(0, 1);
int total = 0, count = 0;
for (int x : nums) {
    total += x;
    count += seen.getOrDefault(total - k, 0);
    seen.merge(total, 1, Integer::sum);
}
""", ["Forgetting the starting 0", "Adding the current total before looking up, which breaks when k is 0", "Storing only whether a total appeared, when you need how often"],
"A stretch's sum is one running total minus an earlier one, so I'll look the earlier one up in a map.", "prefix",
[["The totals so far are 0, 2, 1, 3. The current total is 4 and k is 3. How many stretches end here?", ["0", "1", "2"], 1, "You need an earlier total of 4 - 3 = 1, and there's exactly one."],
 ["Why does the map start with a 0?", ["For stretches that begin at the first item", "To avoid an empty map", "Because sums can be negative"], 0, "Their sum is the whole running total, minus nothing."]]),
I("search-the-answer", 5, "smallest-batch-limit", "Searching for the answer itself", """
Sometimes there's no sorted list, but the possible answers are in order. Say you want the smallest daily limit that finishes all jobs in 3 days. Limits run from small to large, and at some point they switch from too small to big enough.

So guess a limit and test it. The test is usually a simple loop: fill each day until the next job doesn't fit. If the guess works, try smaller. If not, go bigger.

Choose the range with care. The limit can't be below the largest job, and never needs to be above the total.
""", """
lo, hi = max(jobs), sum(jobs)
while lo < hi:
    mid = (lo + hi) // 2
    if days_needed(mid) <= days:
        hi = mid          # works, try smaller
    else:
        lo = mid + 1      # too small
return lo
""", """
int lo = largestJob, hi = totalSize;
while (lo < hi) {
    int mid = lo + (hi - lo) / 2;
    if (daysNeeded(mid) <= days) hi = mid;   // works, try smaller
    else lo = mid + 1;                       // too small
}
return lo;
""", ["Starting lo at 0 or 1, where one job may not fit at all", "Writing the search before the test. Get daysNeeded right first", "Using this when a bigger guess can stop working"],
"If a limit works, any larger one works. So I can binary search the limit and test each guess in O(n).", "answer",
[["A guess works. What next?", ["Return it", "Keep it and look for a smaller one", "Look for a larger one"], 1, "You want the smallest that works, and this one might not be it."],
 ["Why is the largest job the lowest sensible limit?", ["Any lower and that job never fits", "It's the average load", "It makes the maths even"], 0, "Jobs can't be split, so the limit has to hold the biggest one."]]),
I("lru-idea", 6, "lru-cache", "A map and a list working together", """
A least-recently-used cache has to do two things quickly: find a key, and know which key was used longest ago. No single basic structure does both in O(1).

A map finds the entry at once but has no order. A linked list keeps the order but is slow to search. Join them: the map points straight at the list's node.

The list must be doubly linked. To unlink a node you need its neighbour on each side, and you can't afford to walk there. A dummy node at each end means there's always a neighbour.
""", """
def get(key):
    node = where[key]       # map: O(1)
    unlink(node)            # list: O(1)
    add_newest(node)
    return node.value
# over capacity: unlink oldest.next, and delete its key from the map
""", """
int get(int key) {
    Node node = where.get(key);   // map: O(1)
    unlink(node);                 // list: O(1)
    addNewest(node);
    return node.value;
}
// over capacity: unlink oldest.next, and remove its key from the map
""", ["Evicting from the list but forgetting the map", "Not storing the key in the node, so you can't delete it from the map", "Forgetting that updating a value also counts as use"],
"I'll use a map for lookup and a doubly linked list for order, with the map pointing at the nodes, so every operation is O(1).", "lru",
[["Why does each node store its key as well as its value?", ["To delete it from the map when it's evicted", "To keep the list sorted", "To compare two nodes"], 0, "Eviction starts from the list, and you need the key to clean up the map."],
 ["The cache holds 2 keys: 1, then 2. You read 1, then add 3. Which key goes?", ["1", "2", "3"], 1, "Reading 1 made it newer, so 2 is now the oldest."]]),
I("merging-intervals", 8, "maintenance-windows", "Merging overlapping intervals", """
Two intervals overlap when one starts before the other ends. Checking every pair is O(n²), and merged intervals can go on to overlap others, which gets messy.

Sort by start and the mess goes away. As you read from left to right, a new interval either starts inside the last merged one or starts after it. It can't touch anything earlier.

If it starts inside, the merged end is the larger of the two ends. Use max, because the new one might sit fully inside.
""", """
intervals.sort()
out = []
for start, end in intervals:
    if out and start <= out[-1][1]:
        out[-1][1] = max(out[-1][1], end)
    else:
        out.append([start, end])
""", """
Arrays.sort(iv, (a, b) -> Integer.compare(a[0], b[0]));
List<int[]> out = new ArrayList<>();
for (int[] x : iv) {
    int[] last = out.isEmpty() ? null : out.get(out.size() - 1);
    if (last != null && x[0] <= last[1])
        last[1] = Math.max(last[1], x[1]);
    else out.add(new int[]{x[0], x[1]});
}
""", ["Setting the end to the new one instead of the larger one", "Not asking whether touching counts, as in 1–4 and 4–6", "Changing the caller's arrays without saying so"],
"After sorting by start, each interval only has to be compared with the last merged one.", "merge",
[["The last merged interval is 1–10 and the next is 3–5. What's the merged result?", ["1–5", "1–10", "3–10"], 1, "3–5 sits inside. Taking the larger end keeps 10."],
 ["Which part sets the overall cost?", ["The sort, O(n log n)", "The merge pass, O(n)", "Building the output, O(n)"], 0, "The pass afterwards is linear, so sorting is the larger part."]]),
I("topological-sort", 9, "build-order", "What can I do next? Topological sort", """
Some graphs mean "this must come before that": build steps, courses, database migrations. A valid order exists as long as nothing depends on itself through a loop.

Count how many things each item is still waiting for. Anything at zero can go now. When it's done, everything waiting on it waits for one thing fewer. New zeros join the queue.

If the queue runs dry and some items are left, they're all waiting on each other. That's how you detect a cycle.
""", """
needs = [0] * n
for after, before in deps:
    needs[after] += 1
    unlocks[before].append(after)
ready = deque(i for i in range(n) if needs[i] == 0)
while ready:
    x = ready.popleft()
    order.append(x)
    for y in unlocks[x]:
        needs[y] -= 1
        if needs[y] == 0:
            ready.append(y)
return order if len(order) == n else []     # shorter means a cycle
""", """
for (int[] d : deps) {
    needs[d[0]]++;
    unlocks.get(d[1]).add(d[0]);
}
for (int i = 0; i < n; i++) if (needs[i] == 0) ready.add(i);
while (!ready.isEmpty()) {
    int x = ready.poll();
    order.add(x);
    for (int y : unlocks.get(x))
        if (--needs[y] == 0) ready.add(y);
}
// order.size() < n means a cycle
""", ["Reading a pair the wrong way round. Say which one comes first", "Forgetting items with no links at all", "Not checking the length at the end"],
"I'll track how many unmet needs each item has and keep taking the ones at zero. If I can't place them all, there's a cycle.", "topo",
[["The queue is empty but 3 items were never placed. What does that mean?", ["They have no dependencies", "They're stuck in or behind a cycle", "The queue order was wrong"], 1, "Each one is still waiting for something that will never finish."],
 ["The pair is [a, b], meaning a needs b. Whose count goes up?", ["a", "b", "Both"], 0, "a is the one that's waiting."]]),
I("dijkstra", 9, "cheapest-route", "Cheapest path: Dijkstra", """
BFS works when every step costs the same. With different costs, one cheap long route can beat a short dear one, so "fewest steps" is the wrong order to explore in.

Explore in order of total cost instead. Keep a min-heap of places you could go next, with what it costs to get there. Always continue from the cheapest.

When a place comes out of the heap for the first time, its cost is final. Any other way there would have to go through something that already costs at least as much. That only holds if no cost is negative.
""", """
heap, done = [(0, start)], set()
while heap:
    cost, x = heapq.heappop(heap)
    if x == goal:
        return cost
    if x in done:
        continue            # an older, dearer entry
    done.add(x)
    for y, w in graph[x]:
        if y not in done:
            heapq.heappush(heap, (cost + w, y))
""", """
PriorityQueue<int[]> heap =
    new PriorityQueue<>((a, b) -> Integer.compare(a[0], b[0]));
heap.add(new int[]{0, start});
while (!heap.isEmpty()) {
    int[] top = heap.poll();
    int cost = top[0], x = top[1];
    if (x == goal) return cost;
    if (done[x]) continue;          // an older, dearer entry
    done[x] = true;
    for (int[] e : graph.get(x))
        if (!done[e[0]]) heap.add(new int[]{cost + e[1], e[0]});
}
""", ["Marking a place as done when you add it. Here you mark it when it comes out", "Putting (place, cost) in the heap, so it sorts by the wrong thing", "Using it with negative costs"],
"It's BFS with a heap: I always expand the cheapest place so far, so its cost is final when it comes out.", "dijkstra",
[["When is the cost of a place final?", ["When it first goes into the heap", "When it first comes out of the heap", "When every link has been read"], 1, "A cheaper way may still turn up while it waits in the heap."],
 ["Why can the same place be in the heap twice?", ["It was reached by two routes", "The heap has a bug", "It links to itself"], 0, "The cheaper entry comes out first. The later one is skipped."]]),
]
# extra recap questions: (week, question, options, answer index, why)
EXTRA = [dict(week=w, q=q, options=o, a=a, why=y) for w, q, o, a, y in [
(1,"Two separate loops over the same list, one after the other. What's the cost?",["O(n)","O(2ⁿ)","O(n²)"],0,"n + n is 2n, and constants are dropped."),
(1,"For each customer, you scan the full list of orders. There are n of each. What's the cost?",["O(n)","O(n log n)","O(n²)"],2,"n customers times n orders."),
(1,"You halve the search range each step. What's the cost?",["O(log n)","O(n)","O(1)"],0,"The number of halvings is log n."),
(1,"Print a list of names in alphabetical order. What dominates the cost?",["Sorting, O(n log n)","Printing, O(n)","Reading, O(n)"],0,"The sort grows fastest."),
(1,"You need to return the positions of two matching items. What should the map hold?",["Value to position","Value to count","Position to value"],0,"You look up by value and want the position back."),
(1,"Is `x in list` in Python, or `list.contains(x)` in Java, a constant-time check?",["Yes, always","No, it scans the list","Only if the list is sorted"],1,"Use a set when you check often. This hides many O(n²) bugs."),
(1,"You must keep a list's order and drop repeats. What do you use?",["A set of seen items, plus an output list","Only a set","Sort, then scan"],0,"A plain set may lose the order, and so does sorting."),
(1,"Group songs that use exactly the same set of notes. What do you group by?",["The song title","The notes, sorted into one key","The number of notes"],1,"Two songs match when their sorted notes match. Counting notes would mix different songs."),
(1,"Find whether any two employees share a badge number. What do you need?",["A map from badge to count","A set of badges seen","A sorted copy of the employees"],1,"You only need to know if a badge was seen. A map works too, but holds more than you need."),
(1,"A solution takes 1 second for 10,000 items and is O(n²). About how long for 100,000?",["10 seconds","100 seconds","1,000 seconds"],1,"Ten times the input is 10 × 10 times the work."),
(1,"A loop of n steps does one set lookup per step. What's the total cost?",["O(1)","O(n)","O(n²)"],1,"n steps at O(1) each."),
(1,"Two solutions take 5n and n² steps. Which is faster for a million items?",["5n","n²","They're about equal"],0,"5 million against a trillion. The 5 hardly matters."),
(1,"What do you pay for replacing an inner loop with a map?",["Extra memory","Wrong answers on duplicates","A sorted input"],0,"You store up to n entries to save n scans."),
(1,"Inside a loop over n names, you call `sort` on the whole list each time. What's the cost?",["O(n log n)","O(n² log n)","O(n)"],1,"n sorts at O(n log n) each. Sort once, before the loop."),
(1,"You want each customer's list of orders. What should the map hold?",["Customer to list of orders","Order to count","Customer to true or false"],0,"One key per group, holding everything in that group."),
(1,"The input is empty. What should you check before you submit?",["That the code returns something sensible","That the code runs in O(1)","That the map has the right size"],0,"Empty input, one item and all-equal items catch many bugs, so test them every time."),
(2,"You sort an array and then run one inward sweep. What's the total?",["O(n)","O(n log n)","O(n²)"],1,"The sort is the larger part."),
(3,"A window over n items moves each edge forward only. How many moves can there be?",["Up to 2n","Up to n²","Up to log n"],0,"n for each edge."),
(4,"You push and pop each of n items once. What's the total cost?",["O(1)","O(n)","O(n²)"],1,"2n constant-time steps."),
(5,"You binary search over limits up to S and test each in O(n). What's the total?",["O(n log S)","O(n · S)","O(log n)"],0,"log S guesses, each costing n."),
(7,"A recursive function visits every node of a badly lopsided tree. How deep can the call stack get?",["log n","n","2ⁿ"],1,"With one child each, the height equals the number of nodes."),
(8,"You push n items through a heap that never holds more than k. What's the cost?",["O(n log k)","O(n log n)","O(k log n)"],0,"n steps, each on a heap of size k."),
(10,"You list every ordering of n items. How many are there?",["n²","2ⁿ","n!"],2,"n choices, then n - 1, and so on."),
]]
