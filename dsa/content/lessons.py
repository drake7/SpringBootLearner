def L(week, topic, title, idea, spot, py, java, traps, say, viz):
    return dict(week=week, topic=topic, title=title, idea=idea.strip().split("\n\n"), spot=spot,
                py=py.strip("\n"), java=java.strip("\n"), traps=traps, say=say, viz=viz)
LESSONS = [
L(1,"hashing","Counting steps, and hashing","""
Big-O describes how work grows as the input grows. One loop over n items is O(n). A loop inside a loop is usually O(n²). Halving the input each time is O(log n). Drop constants and keep the fastest-growing part.

Most first-draft answers are O(n²) because they look at every pair. A set or map removes the inner loop: remember what you've seen, then ask for it in O(1).

Use a set for "have I seen this?", a map to counts for "how many?", and a map to positions for "where was it?".
""",["You're comparing every item with every other item","The question mentions duplicates, counts, pairs or groups","Order doesn't matter, only membership"],
"""
seen = {}
for i, x in enumerate(items):
    if wanted(x) in seen:       # ask first
        return seen[wanted(x)], i
    seen[x] = i                 # then remember
""","""
Map<Integer, Integer> seen = new HashMap<>();
for (int i = 0; i < items.length; i++) {
    Integer j = seen.get(wanted(items[i]));   // ask first
    if (j != null) return new int[]{j, i};
    seen.put(items[i], i);                    // then remember
}
""",["Adding the item before checking, so it matches itself","Using a list or array as a key: use a tuple in Python or a String in Java","Forgetting that the map costs O(n) space"],
"The brute force checks every pair, which is O(n²). I'll trade O(n) memory for O(1) lookups and get it down to one pass.","hash"),
L(2,"two-pointers","Two pointers","""
Put one pointer at each end, or one in each list, and move them toward the answer. Each step rules something out for good, so the whole search is one pass.

The skill is the argument for each move. Before you move a pointer, finish this sentence: "I can drop this value because…". If you can't, the pattern may not fit.
""",["The input is sorted, or sorting it doesn't lose anything","You need a pair or triple that meets a condition","You're comparing something from both ends, or merging two sorted lists"],
"""
l, r = 0, len(a) - 1
while l < r:
    total = a[l] + a[r]
    if total == target:
        return l, r
    if total < target:
        l += 1      # a[l] is too small for every partner left
    else:
        r -= 1      # a[r] is too big for every partner left
""","""
int l = 0, r = a.length - 1;
while (l < r) {
    int total = a[l] + a[r];
    if (total == target) return new int[]{l, r};
    if (total < target) l++;   // a[l] is too small
    else r--;                  // a[r] is too big
}
""",["Using it on unsorted data","Using l <= r when a pair needs two different positions","Not skipping duplicates when each answer must be unique"],
"Because the list is sorted, if this pair is too small then the left value can't work with anything, so I can drop it.","two"),
L(3,"sliding-window","Sliding window and prefix sums","""
A window is a run of neighbours marked by left and right. Move right to take in a new item. If the window breaks the rule, move left until it's valid again. Each pointer only moves forward, so it's O(n) even with a loop inside a loop.

It works when shrinking always helps a broken window. Negative numbers break that for sums. Then use prefix sums: the sum of a stretch is one running total minus an earlier one, so look earlier totals up in a map.
""",["Longest, shortest or best run of neighbours","The words \"in a row\", \"substring\" or \"last N seconds\"","Count stretches with an exact sum: use prefix sums"],
"""
left = 0
for right, x in enumerate(items):
    add(x)
    while broken():
        remove(items[left])
        left += 1
    best = max(best, right - left + 1)
""","""
int left = 0, best = 0;
for (int right = 0; right < items.length; right++) {
    add(items[right]);
    while (broken()) remove(items[left++]);
    best = Math.max(best, right - left + 1);
}
""",["Moving left backwards when you jump to a stored position","Reading the answer while the window is still broken","Using a window for sums when values can be negative"],
"Each index enters and leaves the window at most once, so although there's a nested loop the total work is linear.","window"),
L(4,"stack","Stacks and monotonic stacks","""
A stack gives you the most recent unfinished thing. Brackets, undo and nested structures all need exactly that.

A monotonic stack keeps its values in order, for example always falling. When a new value breaks the order, pop until it fits. Each pop answers a question for the popped item: "the first bigger value to your right is this one".
""",["Nested or matching structure","\"Next greater\" or \"previous smaller\" item","You keep looking back at the latest unresolved item"],
"""
stack = []                      # indexes still waiting
for i, x in enumerate(items):
    while stack and items[stack[-1]] < x:
        answer[stack.pop()] = i
    stack.append(i)
""","""
Deque<Integer> stack = new ArrayDeque<>();   // indexes still waiting
for (int i = 0; i < items.length; i++) {
    while (!stack.isEmpty() && items[stack.peek()] < items[i])
        answer[stack.pop()] = i;
    stack.push(i);
}
""",["Popping an empty stack","Forgetting what's left on the stack at the end","Storing values when you need distances: store indexes"],
"Each item is pushed once and popped at most once, so the inner while loop adds up to O(n) overall.","stack"),
L(5,"binary-search","Binary search, including on the answer","""
Binary search finds an edge. Picture every position marked no, no, no, yes, yes. You want the first yes. Learn one loop for that and reuse it.

The list doesn't have to exist. If you can guess an answer and check it, and every bigger guess also works, search the range of possible answers. "Smallest limit that finishes in time" is this pattern.
""",["Sorted input","\"Smallest X such that…\" or \"largest X such that…\"","You're asked for O(log n)"],
"""
lo, hi = low, high              # first yes is in [lo, hi]
while lo < hi:
    mid = (lo + hi) // 2
    if works(mid):
        hi = mid                # mid may be the first yes
    else:
        lo = mid + 1            # mid is a no, drop it
return lo
""","""
int lo = low, hi = high;                // first yes is in [lo, hi]
while (lo < hi) {
    int mid = lo + (hi - lo) / 2;       // avoids overflow
    if (works(mid)) hi = mid;           // mid may be the first yes
    else lo = mid + 1;                  // mid is a no, drop it
}
return lo;
""",["Writing lo = mid, which can loop forever","Mixing the lo < hi and lo <= hi versions","(lo + hi) / 2 overflowing in Java"],
"If a limit works, any larger one works too. So the answers go no, no, yes, yes, and I can binary search for the first yes.","binary"),
L(6,"linked-list","Linked lists","""
Almost every linked list question uses three moves: re-point a link, use a dummy node in front, or run two pointers at different speeds or with a gap.

Draw it before you code. Before you overwrite a next link, save where it pointed. A dummy node means the head is no longer a special case.
""",["Reverse, merge, reorder or remove nodes","Find the middle, a cycle, or the nth from the end","Move an item in O(1): pair a doubly linked list with a map"],
"""
prev, cur = None, head
while cur:
    nxt = cur.next      # save
    cur.next = prev     # flip
    prev, cur = cur, nxt    # advance
return prev
""","""
ListNode prev = null, cur = head;
while (cur != null) {
    ListNode nxt = cur.next;   // save
    cur.next = prev;           // flip
    prev = cur;                // advance
    cur = nxt;
}
return prev;
""",["Losing the rest of the list by flipping before saving","Special-casing the head instead of using a dummy","Leaving an old link in place and creating a cycle"],
"I'll put a dummy node in front so that removing the head works the same way as removing any other node.","list"),
L(7,"trees","Trees","""
Most tree questions are one recursive function. Decide three things: what the empty tree returns, what you need from each side, and how to combine them. Then trust the recursive call.

Information can travel up (return values, like height) or down (arguments, like allowed limits). If the question is about rows or the nearest node, use a queue and go level by level.
""",["Depth, balance, paths, or comparing subtrees: DFS","Rows, or fewest steps from the root: BFS","Sorted order in a search tree: in-order walk"],
"""
def solve(node):
    if not node:
        return EMPTY
    left = solve(node.left)
    right = solve(node.right)
    return combine(node.val, left, right)
""","""
int solve(TreeNode node) {
    if (node == null) return EMPTY;
    int left = solve(node.left);
    int right = solve(node.right);
    return combine(node.val, left, right);
}
""",["Checking only parent and child when limits come from every ancestor","Forgetting that recursion uses O(height) memory","Assuming the tree is balanced"],
"I'll define what the function returns for one subtree, handle the empty case, and combine the two sides. It visits each node once.","tree"),
L(8,"heaps-intervals","Heaps and intervals","""
A heap hands you the smallest item quickly while new items keep arriving. Adding and removing cost O(log n), and looking costs O(1). To track the k largest, keep a min-heap of size k and throw out the smallest.

For intervals, sort by start first. Then you only compare with the last merged interval, or keep a heap of end times to see what frees up next.
""",["Top k, kth largest, or a live stream","\"Always take the best one next\"","Meetings, bookings, or anything with start and end"],
"""
heap = []
for x in stream:
    heapq.heappush(heap, x)
    if len(heap) > k:
        heapq.heappop(heap)     # drop the smallest
return heap[0]                  # kth largest
""","""
PriorityQueue<Integer> heap = new PriorityQueue<>();
for (int x : stream) {
    heap.add(x);
    if (heap.size() > k) heap.poll();   // drop the smallest
}
return heap.peek();                     // kth largest
""",["Python only has a min-heap: push negatives for a max-heap","Comparing with a - b in Java, which can overflow: use Integer.compare","Not asking whether touching intervals count as overlapping"],
"I only need the best k items, so a heap of size k gives O(n log k) instead of sorting everything.","heap"),
L(9,"graphs","Graphs","""
A graph is things and links. Grids, dependencies and routes are all graphs. Say what your nodes and edges are before you code.

Pick the tool by the question. Can I reach it, or how many groups: DFS or BFS. Fewest steps: BFS. Lowest total cost: Dijkstra. What must come first: topological sort. Joining groups as links arrive: union-find.

Mark a node as visited when you add it to the queue, not when you take it out. Otherwise it gets added many times.
""",["A grid with neighbours","Dependencies, prerequisites or build order","Shortest, fewest or cheapest route"],
"""
q, seen = deque([start]), {start}
steps = 0
while q:
    for _ in range(len(q)):
        node = q.popleft()
        if node == goal:
            return steps
        for nxt in graph[node]:
            if nxt not in seen:
                seen.add(nxt)       # mark when adding
                q.append(nxt)
    steps += 1
""","""
Deque<Integer> q = new ArrayDeque<>(List.of(start));
Set<Integer> seen = new HashSet<>(List.of(start));
for (int steps = 0; !q.isEmpty(); steps++) {
    for (int left = q.size(); left > 0; left--) {
        int node = q.poll();
        if (node == goal) return steps;
        for (int next : graph.get(node))
            if (seen.add(next)) q.add(next);   // mark when adding
    }
}
""",["Marking visited too late","Using plain BFS when links have different costs","Forgetting parts of the graph that aren't connected"],
"I'll treat each cell as a node with edges to its four neighbours. All moves cost the same, so BFS gives the fewest steps.","grid"),
L(10,"backtracking","Backtracking","""
Backtracking builds an answer one choice at a time. Choose, explore, undo. When a partial answer can't work, stop early.

Draw the decision tree first. What do you choose at each level? When is a path finished? What can you rule out early? Those three answers are the code.
""",["\"All\", \"every\" or \"how many ways\", with small inputs","Combinations, permutations, or filling a board","You need the actual choices, not only a number"],
"""
def walk(state):
    if finished(state):
        out.append(path[:])     # save a copy
        return
    for choice in options(state):
        if not allowed(choice):
            continue
        path.append(choice)     # choose
        walk(next_state)        # explore
        path.pop()              # undo
""","""
void walk(State state) {
    if (finished(state)) {
        out.add(new ArrayList<>(path));   // save a copy
        return;
    }
    for (Choice c : options(state)) {
        if (!allowed(c)) continue;
        path.add(c);                      // choose
        walk(next(state, c));             // explore
        path.remove(path.size() - 1);     // undo
    }
}
""",["Saving the live path instead of a copy","Forgetting to undo one of several changes","Getting the same combination in different orders"],
"There can be 2ⁿ answers, so exponential time is unavoidable. What I can control is stopping early on paths that can't work.","back"),
L(11,"dp-1d","Dynamic programming, one row","""
Dynamic programming is recursion that remembers. If the same smaller question comes up again and again, answer it once and store it.

Work in this order. Say in words what best[i] means. Write how it depends on smaller answers. Set the starting values. Pick a fill order so the smaller answers are ready. Then see whether you can keep only the last few.

If you're stuck, write the plain recursion first and add a memo. That already counts as a full DP answer.
""",["Fewest, most or number of ways","Each choice leaves a smaller version of the same question","Greedy fails on a small example"],
"""
best = [0] + [INF] * amount     # best[a]: fewest notes for a
for a in range(1, amount + 1):
    for n in notes:
        if n <= a:
            best[a] = min(best[a], best[a - n] + 1)
""","""
int[] best = new int[amount + 1];     // best[a]: fewest notes for a
Arrays.fill(best, INF);
best[0] = 0;
for (int a = 1; a <= amount; a++)
    for (int n : notes)
        if (n <= a) best[a] = Math.min(best[a], best[a - n] + 1);
""",["Coding before you can say what the state means","Wrong starting values","Integer.MAX_VALUE + 1 wrapping round in Java"],
"Let me define the state first: best[a] is the fewest notes that make exactly a. The last note could be any of these, so I take the minimum.","coin"),
L(12,"dp-2d","Dynamic programming, a table","""
When two things change, such as positions in two strings or a row and column, the answers form a table.

For two strings, always look at the last characters. If they match, use the diagonal. If not, try dropping one from each side. The extra first row and column stand for the empty string.

Fill a small table by hand before you code. It shows you the starting values and the fill order.
""",["Two strings compared with each other","Routes through a grid","A choice that depends on position and one more number"],
"""
t = [[0] * (m + 1) for _ in range(n + 1)]
for i in range(1, n + 1):
    for j in range(1, m + 1):
        if a[i - 1] == b[j - 1]:
            t[i][j] = t[i - 1][j - 1] + 1
        else:
            t[i][j] = max(t[i - 1][j], t[i][j - 1])
""","""
int[][] t = new int[n + 1][m + 1];
for (int i = 1; i <= n; i++)
    for (int j = 1; j <= m; j++)
        t[i][j] = a.charAt(i - 1) == b.charAt(j - 1)
            ? t[i - 1][j - 1] + 1
            : Math.max(t[i - 1][j], t[i][j - 1]);
""",["Off-by-one between table and string positions","[[0] * m] * n in Python, which repeats the same row","Missing the first row and column when they aren't zero"],
"t[i][j] covers the first i characters of one and the first j of the other. I'll fill a small table by hand to check it.","lcs"),
]
