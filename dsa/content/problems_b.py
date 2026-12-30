import random
from ._p import P, D
R = random.Random(11)
def ints(n, a, b): return [R.randint(a, b) for _ in range(n)]
def grid(h, w, vals): return [[R.choice(vals) for _ in range(w)] for _ in range(h)]

# ---------------------------------------------------------------- week 7
P("org-depth", 7, "Levels in the org chart", "Easy", "trees", """
An org chart is a binary tree. Return how many levels it has. An empty chart has 0 levels.
""", "levels(root:Tree)->int",
[[[3,9,20,None,None,15,7]],[[]],[[1]],[[1,2,None,3,None,4]]], [3,0],
["If you knew the levels in each half, how would you get the answer?",
 "What should an empty tree return?",
 "Return 0 for null, otherwise 1 + max(left, right)."],
"Trust the recursion: ask each child for its answer and combine. The two questions to ask on every tree problem are what the empty case returns and how to combine the two sides.",
"O(n) time, O(height) stack", """
def levels(root):
    if not root:
        return 0
    return 1 + max(levels(root.left), levels(root.right))
""", """
class Solution {
    int levels(TreeNode root) {
        if (root == null) return 0;
        return 1 + Math.max(levels(root.left), levels(root.right));
    }
}
""")
P("rows-of-a-tree", 7, "Read a tree row by row", "Medium", "trees", """
Return the values of a binary tree as a list of rows, top to bottom, each row left to right.
""", "rows(root:Tree)->L<L<int>>",
[[[3,9,20,None,None,15,7]],[[]],[[1]],[[1,2,3,4,None,None,5]]], [[[3],[9,20],[15,7]],[]],
["Recursion goes deep first. Which structure visits things in arrival order?",
 "With a queue, how do you know where one row ends?",
 "Record the queue's size before each row. Pop exactly that many, adding their children for the next row."],
"BFS with a size snapshot. When a row starts, the queue holds exactly that row, so its size tells you where to stop.",
"O(n) time, O(widest row) space", """
from collections import deque

def rows(root):
    out, q = [], deque([root] if root else [])
    while q:
        row = []
        for _ in range(len(q)):
            node = q.popleft()
            row.append(node.val)
            if node.left:
                q.append(node.left)
            if node.right:
                q.append(node.right)
        out.append(row)
    return out
""", """
class Solution {
    List<List<Integer>> rows(TreeNode root) {
        List<List<Integer>> out = new ArrayList<>();
        Deque<TreeNode> q = new ArrayDeque<>();
        if (root != null) q.add(root);
        while (!q.isEmpty()) {
            List<Integer> row = new ArrayList<>();
            for (int left = q.size(); left > 0; left--) {
                TreeNode node = q.poll();
                row.add(node.val);
                if (node.left != null) q.add(node.left);
                if (node.right != null) q.add(node.right);
            }
            out.add(row);
        }
        return out;
    }
}
""")
P("valid-index", 7, "Is this a valid search tree?", "Medium", "trees", """
Return whether a binary tree is a valid search tree: for every node, everything in its left subtree is strictly smaller and everything in its right subtree is strictly larger.
""", "isSearchTree(root:Tree)->bool",
[[[5,3,8,1,4]],[[5,3,8,None,6]],[[]],[[1,1]],[[2,1,3]],[[10,5,15,None,None,6,20]]], [True,False],
["Checking each node against its two children isn't enough. Can you draw a tree that fools it?",
 "Each node must fit inside a range set by its ancestors.",
 "Pass (low, high) down. Going left tightens high to the node's value; going right tightens low."],
"Limits come from every ancestor, not only the parent. Passing a range down carries them. Another good answer: an in-order walk must be strictly increasing.",
"O(n) time, O(height) stack", """
def is_search_tree(root):
    def ok(node, low, high):
        if not node:
            return True
        if (low is not None and node.val <= low) or (high is not None and node.val >= high):
            return False
        return ok(node.left, low, node.val) and ok(node.right, node.val, high)
    return ok(root, None, None)
""", """
class Solution {
    boolean isSearchTree(TreeNode root) {
        return ok(root, Long.MIN_VALUE, Long.MAX_VALUE);
    }

    private boolean ok(TreeNode node, long low, long high) {
        if (node == null) return true;
        if (node.val <= low || node.val >= high) return false;
        return ok(node.left, low, node.val) && ok(node.right, node.val, high);
    }
}
""")
P("closest-shared-manager", 7, "Closest shared manager", "Medium", "trees", """
In an org chart (a binary tree with unique ids), find the lowest person who has both `a` and `b` in their team. A person counts as being in their own team. Both ids exist. Return that person's id.
""", "sharedManager(root:Tree, a:int, b:int)->int",
[[[3,5,1,6,2,0,8],6,2],[[3,5,1,6,2,0,8],5,2],[[1,2],1,2],[[3,5,1,6,2,0,8,None,None,7,4],7,8],[[1],1,1]], [5,5],
["What could a subtree report back to its parent that would help?",
 "Report the node you found, or nothing.",
 "Return the node if it is null, a or b. Otherwise ask both sides: if both report something, this node is the answer. If not, pass up whichever side did."],
"Each call answers \"did you find a, b or their meeting point?\". The first node that hears yes from both sides is where the two paths split.",
"O(n) time, O(height) stack", """
def shared_manager(root, a, b):
    def find(node):
        if not node or node.val in (a, b):
            return node
        left, right = find(node.left), find(node.right)
        return node if left and right else left or right
    return find(root).val
""", """
class Solution {
    int sharedManager(TreeNode root, int a, int b) {
        return find(root, a, b).val;
    }

    private TreeNode find(TreeNode node, int a, int b) {
        if (node == null || node.val == a || node.val == b) return node;
        TreeNode left = find(node.left, a, b), right = find(node.right, a, b);
        if (left != null && right != null) return node;
        return left != null ? left : right;
    }
}
""")
# ---------------------------------------------------------------- week 8
D("live-leaderboard", 8, "Kth best score, live", "Easy", "heaps-intervals", """
Scores stream in. `add(score)` records a score and returns the `k`th highest so far, counting duplicates. If there are fewer than `k` scores, return `-1`. Scores are never negative.
""", "Leaderboard", "k:int", ["add(score:int)->int"],
[[[2],["add",[50]],["add",[70]],["add",[60]],["add",[90]]],[[1],["add",[3]],["add",[1]],["add",[5]]],[[5]]+[["add",[v]] for v in ints(120,0,100)]],
[[-1,50,60,70]],
["Do you need to remember every score?",
 "Only the best k matter. Which of those do you need to look at most?",
 "Keep a min-heap of the best k. After each push, pop if it grows past k. The top is the kth highest."],
"It feels backwards, but a min-heap finds the kth largest: the smallest of the best k sits on top, ready to be returned or thrown out.",
"O(log k) per add, O(k) space", """
import heapq

class Leaderboard:
    def __init__(self, k):
        self.k, self.best = k, []

    def add(self, score):
        heapq.heappush(self.best, score)
        if len(self.best) > self.k:
            heapq.heappop(self.best)
        return self.best[0] if len(self.best) == self.k else -1
""", """
class Leaderboard {
    private final int k;
    private final PriorityQueue<Integer> best = new PriorityQueue<>();

    Leaderboard(int k) { this.k = k; }

    int add(int score) {
        best.add(score);
        if (best.size() > k) best.poll();
        return best.size() == k ? best.peek() : -1;
    }
}
""")
P("maintenance-windows", 8, "Merge maintenance windows", "Medium", "heaps-intervals", """
Each maintenance window is `[start, end]`. Combine windows that overlap or touch, and return the result sorted by start.
""", "mergeWindows(windows:int[][])->int[][]",
[[[[5,8],[1,3],[2,4],[8,9]]],[[[1,4]]],[[]],[[[1,10],[2,3],[4,5]]],[[[1,2],[3,4]]],[[[a,a+R.randint(0,30)] for a in ints(400,0,9000)]]], [[[1,4],[5,9]],[[1,4]]],
["In what order would overlaps be easiest to spot?",
 "After sorting by start, a window can only join the last merged one.",
 "If start <= last end, extend it with max(last end, end). Otherwise start a new window."],
"Sorting by start means you only ever compare with the last merged window. Use max when extending, because a window can sit entirely inside another.",
"O(n log n) time, O(n) space", """
def merge_windows(windows):
    out = []
    for start, end in sorted(windows):
        if out and start <= out[-1][1]:
            out[-1][1] = max(out[-1][1], end)
        else:
            out.append([start, end])
    return out
""", """
class Solution {
    int[][] mergeWindows(int[][] windows) {
        Arrays.sort(windows, (x, y) -> Integer.compare(x[0], y[0]));
        List<int[]> out = new ArrayList<>();
        for (int[] w : windows) {
            int[] last = out.isEmpty() ? null : out.get(out.size() - 1);
            if (last != null && w[0] <= last[1]) last[1] = Math.max(last[1], w[1]);
            else out.add(new int[]{w[0], w[1]});
        }
        return out.toArray(new int[0][]);
    }
}
""")
P("rooms-needed", 8, "Interview rooms needed", "Medium", "heaps-intervals", """
Each interview is `[start, end]`. One that ends at time `t` frees its room for another starting at `t`. Return the fewest rooms that fit them all.
""", "roomsNeeded(slots:int[][])->int",
[[[[9,12],[10,11],[11,13]]],[[]],[[[1,2],[2,3]]],[[[1,5],[2,6],[3,7],[6,8]]],[[[a,a+R.randint(1,60)] for a in ints(500,0,5000)]]], [2,0],
["Take interviews in start order. When can a new one reuse a room?",
 "You only care about the room that frees up first. What gives you the smallest item quickly?",
 "Keep a min-heap of end times. If the smallest end <= start, pop it. Push the new end. The answer is the heap's size at the finish."],
"The heap holds one end time per room. Reusing the earliest-free room is always at least as good as any other. The heap never shrinks overall, so its final size is the peak.",
"O(n log n) time, O(n) space", """
import heapq

def rooms_needed(slots):
    ends = []
    for start, end in sorted(slots):
        if ends and ends[0] <= start:
            heapq.heapreplace(ends, end)
        else:
            heapq.heappush(ends, end)
    return len(ends)
""", """
class Solution {
    int roomsNeeded(int[][] slots) {
        Arrays.sort(slots, (x, y) -> Integer.compare(x[0], y[0]));
        PriorityQueue<Integer> ends = new PriorityQueue<>();
        for (int[] s : slots) {
            if (!ends.isEmpty() && ends.peek() <= s[0]) ends.poll();
            ends.add(s[1]);
        }
        return ends.size();
    }
}
""")
P("match-orders", 8, "Match buy and sell orders", "Hard", "heaps-intervals", """
Orders arrive one at a time as `[side, price, qty]`, where side `0` is buy and `1` is sell. A new buy trades with the cheapest waiting sell priced at or below it. A new sell trades with the highest waiting buy priced at or above it. For equal prices, the order that has waited longest goes first. Trades happen at the waiting order's price. Keep matching until the new order is filled or nothing fits, then any remainder waits. Return every trade as `[price, qty]` in the order it happens.
""", "matchOrders(orders:int[][])->L<L<int>>",
[[[[1,101,5],[1,100,3],[0,101,6]]],[[[0,10,1],[1,11,1]]],[[]],[[[0,10,2],[0,10,3],[0,12,1],[1,10,5]]],[[[R.randint(0,1),R.randint(90,110),R.randint(1,20)] for _ in range(300)]]], [[[100,3],[101,3]],[]],
["Which waiting order do you need each time a new one arrives?",
 "Best price first, then longest waiting. Use one heap per side.",
 "Sells: min-heap on (price, arrival). Buys: max-heap on price, then arrival. Loop while the top fits and quantity remains."],
"Two heaps keep the best waiting order of each side on top. Including the arrival number in the ordering settles ties fairly. In an interview, build it in steps: whole fills first, then partial fills, then ties.",
"O(n log n) time, O(n) space", """
import heapq

def match_orders(orders):
    waiting = ([], [])                 # buys, sells
    trades = []
    for arrival, (side, price, qty) in enumerate(orders):
        other = waiting[1 - side]
        while qty and other:
            rank, when, left = other[0]
            best = rank if side == 0 else -rank
            fits = best <= price if side == 0 else best >= price
            if not fits:
                break
            take = min(qty, left)
            trades.append([best, take])
            qty -= take
            if take == left:
                heapq.heappop(other)
            else:
                heapq.heapreplace(other, (rank, when, left - take))
        if qty:
            heapq.heappush(waiting[side], (-price if side == 0 else price, arrival, qty))
    return trades
""", """
class Solution {
    List<List<Integer>> matchOrders(int[][] orders) {
        // each waiting entry: {price, arrival, qty}
        PriorityQueue<int[]> buys = new PriorityQueue<>((x, y) ->
            x[0] != y[0] ? Integer.compare(y[0], x[0]) : Integer.compare(x[1], y[1]));
        PriorityQueue<int[]> sells = new PriorityQueue<>((x, y) ->
            x[0] != y[0] ? Integer.compare(x[0], y[0]) : Integer.compare(x[1], y[1]));
        List<List<Integer>> trades = new ArrayList<>();
        for (int i = 0; i < orders.length; i++) {
            boolean buy = orders[i][0] == 0;
            int price = orders[i][1], qty = orders[i][2];
            PriorityQueue<int[]> other = buy ? sells : buys;
            while (qty > 0 && !other.isEmpty()) {
                int[] best = other.peek();
                boolean fits = buy ? best[0] <= price : best[0] >= price;
                if (!fits) break;
                int take = Math.min(qty, best[2]);
                trades.add(Arrays.asList(best[0], take));
                qty -= take;
                best[2] -= take;              // qty isn't part of the ordering
                if (best[2] == 0) other.poll();
            }
            if (qty > 0) (buy ? buys : sells).add(new int[]{price, i, qty});
        }
        return trades;
    }
}
""")
# ---------------------------------------------------------------- week 9
P("outage-zones", 9, "Count outage zones", "Medium", "graphs", """
A city map is a grid where `1` is a block without power and `0` is fine. Blocks that touch up, down, left or right belong to the same outage. Return how many separate outages there are.
""", "countOutages(city:int[][])->int",
[[[[1,1,0],[0,0,1],[1,0,1]]],[[[0]]],[[[1]]],[[[1,0,1],[0,1,0],[1,0,1]]],[grid(30,30,[0,1])]], [3,0],
["When you find an affected block, how do you avoid counting its neighbours again?",
 "Explore the whole outage and mark it before moving on.",
 "Scan every cell. On an unmarked 1, add one and flood fill with DFS or BFS, marking cells as you reach them."],
"The grid is a graph in disguise. Every flood fill consumes exactly one connected group, so the number of fills is the answer. Mark cells when you add them, not when you process them.",
"O(rows · cols) time and space", """
def count_outages(city):
    rows, cols = len(city), len(city[0])
    seen, zones = set(), 0
    for r in range(rows):
        for c in range(cols):
            if city[r][c] == 0 or (r, c) in seen:
                continue
            zones += 1
            seen.add((r, c))
            stack = [(r, c)]
            while stack:
                y, x = stack.pop()
                for ny, nx in ((y+1, x), (y-1, x), (y, x+1), (y, x-1)):
                    if 0 <= ny < rows and 0 <= nx < cols and city[ny][nx] and (ny, nx) not in seen:
                        seen.add((ny, nx))
                        stack.append((ny, nx))
    return zones
""", """
class Solution {
    int countOutages(int[][] city) {
        int zones = 0;
        for (int r = 0; r < city.length; r++)
            for (int c = 0; c < city[0].length; c++)
                if (city[r][c] == 1) {
                    zones++;
                    fill(city, r, c);
                }
        return zones;
    }

    // Marks by overwriting. Ask your interviewer whether changing the input is fine.
    private void fill(int[][] city, int r, int c) {
        if (r < 0 || c < 0 || r >= city.length || c >= city[0].length || city[r][c] != 1) return;
        city[r][c] = 0;
        fill(city, r + 1, c);
        fill(city, r - 1, c);
        fill(city, r, c + 1);
        fill(city, r, c - 1);
    }
}
""")
P("patch-rollout", 9, "Patch rollout time", "Medium", "graphs", """
In a server rack grid, `0` is an empty slot, `1` is an unpatched server and `2` is a patched one. Each minute, every patched server patches its up, down, left and right neighbours. Return the minutes until all servers are patched, or `-1` if some never will be.
""", "rolloutMinutes(rack:int[][])->int",
[[[[2,1,1],[1,1,0],[0,1,1]]],[[[2,1,0],[0,0,1]]],[[[0,2]]],[[[1]]],[[[0]]],[[[2]+[1]*19]+[[1]*20 for _ in range(19)]]], [4,-1],
["Several servers spread at once. Where should BFS start?",
 "Put every patched server in the queue at minute 0.",
 "Run BFS one layer per minute and count unpatched servers left. Return -1 if any remain."],
"Multi-source BFS acts as if one hidden source feeds every start. Layers equal minutes. Handle the case with nothing to patch: the answer is 0.",
"O(rows · cols) time and space", """
from collections import deque

def rollout_minutes(rack):
    rows, cols = len(rack), len(rack[0])
    q, todo, done = deque(), 0, set()
    for r in range(rows):
        for c in range(cols):
            if rack[r][c] == 2:
                q.append((r, c))
            elif rack[r][c] == 1:
                todo += 1
    minutes = 0
    while q and todo:
        minutes += 1
        for _ in range(len(q)):
            y, x = q.popleft()
            for ny, nx in ((y+1, x), (y-1, x), (y, x+1), (y, x-1)):
                if 0 <= ny < rows and 0 <= nx < cols and rack[ny][nx] == 1 and (ny, nx) not in done:
                    done.add((ny, nx))
                    todo -= 1
                    q.append((ny, nx))
    return -1 if todo else minutes
""", """
class Solution {
    int rolloutMinutes(int[][] rack) {
        int rows = rack.length, cols = rack[0].length, todo = 0, minutes = 0;
        Deque<int[]> q = new ArrayDeque<>();
        for (int r = 0; r < rows; r++)
            for (int c = 0; c < cols; c++) {
                if (rack[r][c] == 2) q.add(new int[]{r, c});
                else if (rack[r][c] == 1) todo++;
            }
        int[][] moves = {{1, 0}, {-1, 0}, {0, 1}, {0, -1}};
        while (!q.isEmpty() && todo > 0) {
            minutes++;
            for (int left = q.size(); left > 0; left--) {
                int[] cell = q.poll();
                for (int[] m : moves) {
                    int r = cell[0] + m[0], c = cell[1] + m[1];
                    if (r < 0 || c < 0 || r >= rows || c >= cols || rack[r][c] != 1) continue;
                    rack[r][c] = 2;
                    todo--;
                    q.add(new int[]{r, c});
                }
            }
        }
        return todo > 0 ? -1 : minutes;
    }
}
""")
P("build-order", 9, "Service build order", "Medium", "graphs", """
Services are numbered `0` to `n-1`. Each `[a, b]` in `deps` means service `a` needs `b` built first. Return a valid build order. When several services are ready, build the smallest number first. If there's a cycle, return an empty list.
""", "buildOrder(n:int, deps:int[][])->int[]",
[[4,[[1,0],[2,0],[3,1],[3,2]]],[2,[[0,1],[1,0]]],[3,[]],[1,[]],[5,[[0,4],[1,4],[4,3]]]], [[0,1,2,3],[]],
["Which services can you build right now?",
 "Those with nothing left to wait for. What changes after you build one?",
 "Count unmet needs per service. Put the zeros in a min-heap. Pop one, build it, reduce its dependents, push new zeros. If you built fewer than n, there's a cycle."],
"This is Kahn's algorithm for topological sort. Services in a cycle never reach zero needs, so a short result tells you there's a cycle. The heap is only there for the smallest-first rule; a plain queue gives any valid order.",
"O((n + d) log n) time, O(n + d) space", """
import heapq

def build_order(n, deps):
    needs, unlocks = [0] * n, [[] for _ in range(n)]
    for a, b in deps:
        needs[a] += 1
        unlocks[b].append(a)
    ready = [s for s in range(n) if needs[s] == 0]
    order = []
    while ready:
        s = heapq.heappop(ready)
        order.append(s)
        for t in unlocks[s]:
            needs[t] -= 1
            if needs[t] == 0:
                heapq.heappush(ready, t)
    return order if len(order) == n else []
""", """
class Solution {
    int[] buildOrder(int n, int[][] deps) {
        int[] needs = new int[n];
        List<List<Integer>> unlocks = new ArrayList<>();
        for (int i = 0; i < n; i++) unlocks.add(new ArrayList<>());
        for (int[] d : deps) {
            needs[d[0]]++;
            unlocks.get(d[1]).add(d[0]);
        }
        PriorityQueue<Integer> ready = new PriorityQueue<>();
        for (int s = 0; s < n; s++) if (needs[s] == 0) ready.add(s);
        int[] order = new int[n];
        int built = 0;
        while (!ready.isEmpty()) {
            int s = ready.poll();
            order[built++] = s;
            for (int t : unlocks.get(s)) if (--needs[t] == 0) ready.add(t);
        }
        return built == n ? order : new int[0];
    }
}
""")
P("cheapest-route", 9, "Cheapest payment route", "Medium", "graphs", """
Banks are numbered `0` to `n-1`. Each `[from, to, fee]` is a one-way link with a fee of at least 0. Return the lowest total fee to move money from `src` to `dst`, or `-1` if it can't be done.
""", "cheapestRoute(n:int, links:int[][], src:int, dst:int)->int",
[[4,[[0,1,5],[0,2,1],[2,1,2],[1,3,1]],0,3],[2,[],0,1],[1,[],0,0],[3,[[0,1,0],[1,2,0]],0,2],[60,[[R.randrange(60),R.randrange(60),R.randint(1,50)] for _ in range(300)],0,59]], [4,-1],
["Plain BFS counts hops. Why isn't that enough here?",
 "Always continue from the cheapest bank reached so far.",
 "Dijkstra: a min-heap of (cost, bank). Pop the cheapest, skip it if you've finished it, otherwise push its neighbours with cost + fee."],
"When a bank is popped for the first time, no cheaper way to reach it can appear later, because fees are never negative. Say that condition aloud; with negative fees you'd need Bellman-Ford.",
"O(E log E) time, O(V + E) space", """
import heapq

def cheapest_route(n, links, src, dst):
    out = [[] for _ in range(n)]
    for a, b, fee in links:
        out[a].append((b, fee))
    heap, done = [(0, src)], set()
    while heap:
        cost, bank = heapq.heappop(heap)
        if bank == dst:
            return cost
        if bank in done:
            continue
        done.add(bank)
        for nxt, fee in out[bank]:
            if nxt not in done:
                heapq.heappush(heap, (cost + fee, nxt))
    return -1
""", """
class Solution {
    int cheapestRoute(int n, int[][] links, int src, int dst) {
        List<List<int[]>> out = new ArrayList<>();
        for (int i = 0; i < n; i++) out.add(new ArrayList<>());
        for (int[] l : links) out.get(l[0]).add(new int[]{l[1], l[2]});
        PriorityQueue<int[]> heap = new PriorityQueue<>((x, y) -> Integer.compare(x[0], y[0]));
        boolean[] done = new boolean[n];
        heap.add(new int[]{0, src});
        while (!heap.isEmpty()) {
            int[] top = heap.poll();
            int cost = top[0], bank = top[1];
            if (bank == dst) return cost;
            if (done[bank]) continue;
            done[bank] = true;
            for (int[] next : out.get(bank))
                if (!done[next[0]]) heap.add(new int[]{cost + next[1], next[0]});
        }
        return -1;
    }
}
""")
# ---------------------------------------------------------------- week 10
P("feature-flags", 10, "Every feature combination", "Medium", "backtracking", """
Given different feature ids, return every possible set of features you could switch on, including none. Any order is fine.
""", "combinations(features:int[])->L<L<int>>",
[[[1,2]],[[]],[[7]],[[1,2,3,4,5]]], [[[],[1],[2],[1,2]],[[]]],
["For each feature you have exactly two options. What are they?",
 "Draw the decision tree for [1, 2]. Where are the answers?",
 "Recurse on the index: skip the feature, then take it, recurse, and undo. Save a copy at the end."],
"Backtracking is choose, explore, undo. Save a copy of the path: the live list keeps changing after you store it. With n choices of two there are 2ⁿ answers, so exponential time is unavoidable.",
"O(n · 2ⁿ) time, O(n) depth", """
def combinations(features):
    out, path = [], []
    def walk(i):
        if i == len(features):
            out.append(path[:])
            return
        walk(i + 1)                 # skip it
        path.append(features[i])    # take it
        walk(i + 1)
        path.pop()                  # undo
    walk(0)
    return out
""", """
class Solution {
    private final List<List<Integer>> out = new ArrayList<>();
    private final List<Integer> path = new ArrayList<>();

    List<List<Integer>> combinations(int[] features) {
        walk(features, 0);
        return out;
    }

    private void walk(int[] features, int i) {
        if (i == features.length) {
            out.add(new ArrayList<>(path));
            return;
        }
        walk(features, i + 1);                // skip it
        path.add(features[i]);                // take it
        walk(features, i + 1);
        path.remove(path.size() - 1);         // undo
    }
}
""", cmp="deep")
P("exact-gift-cards", 10, "Spend it exactly", "Medium", "backtracking", """
You have gift card values, all different and positive, with unlimited copies of each. Return every different mix that adds up to exactly `total`. Any order is fine.
""", "exactMixes(cards:int[], total:int)->L<L<int>>",
[[[2,3,5],8],[[4],3],[[7,3,2],18],[[1],3]], [[[2,2,2,2],[2,3,3],[3,5]],[]],
["How do you stop [2,3] and [3,2] both appearing?",
 "Only pick cards at or after the current position.",
 "walk(start, left): for each i from start, if cards[i] <= left, take it and call walk(i, left - cards[i]), then undo. Passing i allows reuse."],
"Moving only forward through the cards gives each mix one official order. Passing i rather than i + 1 is the single change that allows reuse. Sorting first lets you stop early.",
"Exponential in total / smallest card", """
def exact_mixes(cards, total):
    cards = sorted(cards)
    out, path = [], []
    def walk(start, left):
        if left == 0:
            out.append(path[:])
            return
        for i in range(start, len(cards)):
            if cards[i] > left:
                break
            path.append(cards[i])
            walk(i, left - cards[i])
            path.pop()
    walk(0, total)
    return out
""", """
class Solution {
    private final List<List<Integer>> out = new ArrayList<>();
    private final List<Integer> path = new ArrayList<>();

    List<List<Integer>> exactMixes(int[] cards, int total) {
        Arrays.sort(cards);
        walk(cards, 0, total);
        return out;
    }

    private void walk(int[] cards, int start, int left) {
        if (left == 0) {
            out.add(new ArrayList<>(path));
            return;
        }
        for (int i = start; i < cards.length && cards[i] <= left; i++) {
            path.add(cards[i]);
            walk(cards, i, left - cards[i]);
            path.remove(path.size() - 1);
        }
    }
}
""", cmp="deep")
P("word-trail", 10, "Trace a word on the board", "Medium", "backtracking", """
Each string in `board` is a row of letters. Return whether you can spell `word` by stepping up, down, left or right, without using a cell twice.
""", "canTrace(board:str[], word:str)->bool",
[[["cats","xoea","brdl"],"coed"],[["ab","cd"],"abcd"],[["a"],"a"],[["aaa","aab"],"aaaaab"],[["ab","ba"],"abab"]], [False,False],
["Where could the word start? What do you try next from there?",
 "How do you remember which cells the current path uses, and forget them when you back out?",
 "DFS from every cell with an index into word. Blank the cell while exploring, then restore it."],
"Used cells belong to the current path only, so mark on the way in and restore on the way out. Compare that with flood fill, where marks are permanent.",
"O(cells · 3^L) time for word length L, O(L) depth", """
def can_trace(board, word):
    g = [list(row) for row in board]
    def walk(r, c, i):
        if i == len(word):
            return True
        if not (0 <= r < len(g) and 0 <= c < len(g[0])) or g[r][c] != word[i]:
            return False
        g[r][c] = "#"
        found = any(walk(r + dr, c + dc, i + 1) for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)))
        g[r][c] = word[i]
        return found
    return any(walk(r, c, 0) for r in range(len(g)) for c in range(len(g[0])))
""", """
class Solution {
    boolean canTrace(String[] board, String word) {
        char[][] g = new char[board.length][];
        for (int r = 0; r < g.length; r++) g[r] = board[r].toCharArray();
        for (int r = 0; r < g.length; r++)
            for (int c = 0; c < g[0].length; c++)
                if (walk(g, word, r, c, 0)) return true;
        return false;
    }

    private boolean walk(char[][] g, String word, int r, int c, int i) {
        if (i == word.length()) return true;
        if (r < 0 || c < 0 || r >= g.length || c >= g[0].length || g[r][c] != word.charAt(i)) return false;
        g[r][c] = '#';
        boolean found = walk(g, word, r + 1, c, i + 1) || walk(g, word, r - 1, c, i + 1)
                     || walk(g, word, r, c + 1, i + 1) || walk(g, word, r, c - 1, i + 1);
        g[r][c] = word.charAt(i);
        return found;
    }
}
""")
P("quiet-queens", 10, "Queens that ignore each other", "Hard", "backtracking", """
Return how many ways you can place `n` queens on an `n` by `n` board so that no two share a row, column or diagonal.
""", "countQueens(n:int)->int",
[[4],[1],[2],[3],[6],[8]], [2,1],
["Each row holds exactly one queen. What does that leave you to choose?",
 "How can you tell in O(1) that a diagonal is taken?",
 "Go row by row. Keep sets for columns, r - c and r + c. Place, recurse to the next row, remove."],
"Cells on one diagonal share r - c, and on the other share r + c. Three sets make each check O(1), and failing early prunes most of the tree.",
"Roughly O(n!) time, O(n) space", """
def count_queens(n):
    cols, down, up = set(), set(), set()
    def place(r):
        if r == n:
            return 1
        ways = 0
        for c in range(n):
            if c in cols or r - c in down or r + c in up:
                continue
            cols.add(c); down.add(r - c); up.add(r + c)
            ways += place(r + 1)
            cols.remove(c); down.remove(r - c); up.remove(r + c)
        return ways
    return place(0)
""", """
class Solution {
    int countQueens(int n) {
        return place(0, n, new boolean[n], new boolean[2 * n], new boolean[2 * n]);
    }

    private int place(int r, int n, boolean[] cols, boolean[] down, boolean[] up) {
        if (r == n) return 1;
        int ways = 0;
        for (int c = 0; c < n; c++) {
            if (cols[c] || down[r - c + n] || up[r + c]) continue;
            cols[c] = down[r - c + n] = up[r + c] = true;
            ways += place(r + 1, n, cols, down, up);
            cols[c] = down[r - c + n] = up[r + c] = false;
        }
        return ways;
    }
}
""")
# ---------------------------------------------------------------- week 11
P("toll-stairs", 11, "Toll stairs", "Easy", "dp-1d", """
Stepping on stair `i` costs `toll[i]`. From a stair you can climb one or two. You may start on stair 0 or stair 1, and you're done once you pass the last stair. Return the lowest total cost. There are at least two stairs.
""", "cheapestClimb(toll:int[])->int",
[[[10,15,20]],[[1,100,1,1,1,100,1,1,100,1]],[[0,0]],[[5,3]],[ints(900,0,99)]], [15,6],
["Stand on stair i. Which stairs could you have come from?",
 "The cheapest way to reach i depends only on i-1 and i-2.",
 "best[i] = toll[i] + min(best[i-1], best[i-2]). The answer is the smaller of the last two. You only need two variables."],
"Name the state (cheapest cost to stand on stair i), then write how it depends on smaller states. If only the last two matter, keep only two variables.",
"O(n) time, O(1) space", """
def cheapest_climb(toll):
    two_back, one_back = toll[0], toll[1]
    for cost in toll[2:]:
        two_back, one_back = one_back, cost + min(one_back, two_back)
    return min(one_back, two_back)
""", """
class Solution {
    int cheapestClimb(int[] toll) {
        int twoBack = toll[0], oneBack = toll[1];
        for (int i = 2; i < toll.length; i++) {
            int here = toll[i] + Math.min(oneBack, twoBack);
            twoBack = oneBack;
            oneBack = here;
        }
        return Math.min(oneBack, twoBack);
    }
}
""")
P("no-neighbour-ads", 11, "No two ads in a row", "Medium", "dp-1d", """
Each slot in a show would earn `pay[i]` if you sell it. You can't sell two slots next to each other. Return the most you can earn.
""", "bestAds(pay:int[])->int",
[[[2,7,9,3,1]],[[]],[[5]],[[2,1,1,2]],[ints(1200,0,400)]], [12,0],
["At each slot you either sell it or skip it. What does selling force?",
 "best up to i = max(skip i, sell i + best up to i-2).",
 "Keep two totals: best with the previous slot and best with the one before that."],
"Two choices per slot, each leaning on a smaller answer. Test [2,1,1,2] to see why simply taking every other slot is wrong.",
"O(n) time, O(1) space", """
def best_ads(pay):
    before, best = 0, 0
    for p in pay:
        before, best = best, max(best, before + p)
    return best
""", """
class Solution {
    int bestAds(int[] pay) {
        int before = 0, best = 0;
        for (int p : pay) {
            int next = Math.max(best, before + p);
            before = best;
            best = next;
        }
        return best;
    }
}
""")
P("fewest-notes", 11, "Fewest notes to pay out", "Medium", "dp-1d", """
A machine has unlimited notes of the given values. Return the fewest notes that make exactly `amount`, or `-1` if it can't be done.
""", "fewestNotes(notes:int[], amount:int)->int",
[[[1,3,4],6],[[2],3],[[5],0],[[2,5,10,1],27],[[186,419,83,408],6249]], [2,-1],
["Why does always taking the biggest note fail for 6 with notes 1, 3 and 4?",
 "If the last note was 4, what's left to solve?",
 "best[a] = 1 + min(best[a - note]) over every note that fits. Start with best[0] = 0 and fill upwards."],
"Greedy picks 4+1+1, but 3+3 is better. Trying every possible last note covers all options, and filling amounts upwards means the smaller answers are ready.",
"O(amount · notes) time, O(amount) space", """
def fewest_notes(notes, amount):
    best = [0] + [float("inf")] * amount
    for a in range(1, amount + 1):
        for n in notes:
            if n <= a:
                best[a] = min(best[a], best[a - n] + 1)
    return best[amount] if best[amount] != float("inf") else -1
""", """
class Solution {
    int fewestNotes(int[] notes, int amount) {
        int[] best = new int[amount + 1];
        Arrays.fill(best, amount + 1);        // stands for "impossible"
        best[0] = 0;
        for (int a = 1; a <= amount; a++)
            for (int n : notes)
                if (n <= a) best[a] = Math.min(best[a], best[a - n] + 1);
        return best[amount] > amount ? -1 : best[amount];
    }
}
""")
P("rising-quarters", 11, "Longest rising pick", "Medium", "dp-1d", """
Given quarterly revenue, pick quarters in order (you can skip some) so that each pick is strictly higher than the one before. Return the most quarters you can pick.
""", "longestRise(rev:int[])->int",
[[[4,2,5,3,7]],[[]],[[3,3,3]],[[1,2,3]],[[10,9,2,5,3,7,101,18]],[ints(900,0,5000)]], [3,0],
["Let best[i] be the longest pick that ends at quarter i. What could come just before it?",
 "Any earlier quarter with lower revenue. That gives O(n²).",
 "Faster: keep tails[k], the smallest ending value of a rising pick of length k + 1. Binary search each value's place and overwrite."],
"Start with the O(n²) version and say so. The faster one works because a smaller ending value can only make a pick easier to extend. tails isn't an actual pick, but its length is right.",
"O(n log n) time, O(n) space", """
from bisect import bisect_left

def longest_rise(rev):
    tails = []
    for x in rev:
        i = bisect_left(tails, x)
        if i == len(tails):
            tails.append(x)
        else:
            tails[i] = x
    return len(tails)
""", """
class Solution {
    int longestRise(int[] rev) {
        int[] tails = new int[rev.length];
        int size = 0;
        for (int x : rev) {
            int lo = 0, hi = size;
            while (lo < hi) {
                int mid = (lo + hi) / 2;
                if (tails[mid] < x) lo = mid + 1;
                else hi = mid;
            }
            tails[lo] = x;
            if (lo == size) size++;
        }
        return size;
    }
}
""")
# ---------------------------------------------------------------- week 12
P("split-into-words", 12, "Split a hashtag into words", "Medium", "dp-2d", """
Return whether `tag` can be cut into pieces that are all in `words`. Words can be reused.
""", "canSplit(tag:str, words:str[])->bool",
[["codeeveryday",["code","every","day"]],["catsandog",["cats","dog","sand","and","cat"]],["aaaa",["aa"]],["a",["b"]],["a"*150+"b",["a","aa","aaa"]]], [True,False],
["If the first i letters can be split, what does that let you do?",
 "Let ok[i] mean the first i letters can be split.",
 "ok[i] is true if some j has ok[j] and tag[j:i] in the word set. ok[0] is true."],
"Plain recursion re-solves the same tail over and over, and the last test shows how bad that gets. There are only n + 1 different tails, so store each answer once.",
"O(n · longest word) substring checks, O(n) space", """
def can_split(tag, words):
    bank = set(words)
    longest = max(map(len, bank))
    ok = [True] + [False] * len(tag)
    for i in range(1, len(tag) + 1):
        for j in range(max(0, i - longest), i):
            if ok[j] and tag[j:i] in bank:
                ok[i] = True
                break
    return ok[-1]
""", """
class Solution {
    boolean canSplit(String tag, String[] words) {
        Set<String> bank = new HashSet<>(Arrays.asList(words));
        int longest = 0;
        for (String w : words) longest = Math.max(longest, w.length());
        boolean[] ok = new boolean[tag.length() + 1];
        ok[0] = true;
        for (int i = 1; i <= tag.length(); i++)
            for (int j = Math.max(0, i - longest); j < i && !ok[i]; j++)
                ok[i] = ok[j] && bank.contains(tag.substring(j, i));
        return ok[tag.length()];
    }
}
""")
P("courier-paths", 12, "Courier paths", "Medium", "dp-2d", """
A courier starts at the top-left of a grid and moves only right or down to the bottom-right. `1` marks a closed street. Return the number of different routes. The start or finish may be closed.
""", "countPaths(streets:int[][])->int",
[[[[0,0,0],[0,1,0],[0,0,0]]],[[[1]]],[[[0]]],[[[0,0],[1,0]]],[[[0,1],[1,0]]],[[[0]*10 for _ in range(10)]]], [2,0],
["Into any cell, how many directions can you arrive from?",
 "paths[r][c] = paths from above + paths from the left.",
 "Use one row: if the cell is closed set 0, else row[c] += row[c-1]. row[c] still holds the value from above."],
"Each cell adds the two ways in. One reused row works because, before updating, row[c] is the count from above and row[c-1] is the new count from the left.",
"O(rows · cols) time, O(cols) space", """
def count_paths(streets):
    row = [0] * len(streets[0])
    row[0] = 1
    for street in streets:
        for c, closed in enumerate(street):
            if closed:
                row[c] = 0
            elif c:
                row[c] += row[c - 1]
    return row[-1]
""", """
class Solution {
    int countPaths(int[][] streets) {
        int[] row = new int[streets[0].length];
        row[0] = 1;
        for (int[] street : streets)
            for (int c = 0; c < row.length; c++) {
                if (street[c] == 1) row[c] = 0;
                else if (c > 0) row[c] += row[c - 1];
            }
        return row[row.length - 1];
    }
}
""")
P("shared-history", 12, "Longest shared history", "Medium", "dp-2d", """
Two users' click trails are strings. Return the length of the longest sequence of clicks that appears in both, in order but not necessarily side by side.
""", "sharedLength(a:str, b:str)->int",
[["abcde","ace"],["abc","xyz"],["","a"],["same","same"],["".join(R.choice("abcd") for _ in range(150)),"".join(R.choice("abcd") for _ in range(140))]], [3,0],
["Look at the last click of each trail. What if they match? What if they don't?",
 "If they match, both move back one. If not, drop one from either side.",
 "Table t[i][j] for the first i and j clicks: match gives t[i-1][j-1] + 1, else max(t[i-1][j], t[i][j-1])."],
"Two strings usually mean a table with one string on each side. The extra row and column of zeros stand for empty strings and remove the edge cases.",
"O(n · m) time, O(m) space with one row", """
def shared_length(a, b):
    t = [[0] * (len(b) + 1) for _ in range(len(a) + 1)]
    for i in range(1, len(a) + 1):
        for j in range(1, len(b) + 1):
            if a[i - 1] == b[j - 1]:
                t[i][j] = t[i - 1][j - 1] + 1
            else:
                t[i][j] = max(t[i - 1][j], t[i][j - 1])
    return t[-1][-1]
""", """
class Solution {
    int sharedLength(String a, String b) {
        int[][] t = new int[a.length() + 1][b.length() + 1];
        for (int i = 1; i <= a.length(); i++)
            for (int j = 1; j <= b.length(); j++)
                t[i][j] = a.charAt(i - 1) == b.charAt(j - 1)
                    ? t[i - 1][j - 1] + 1
                    : Math.max(t[i - 1][j], t[i][j - 1]);
        return t[a.length()][b.length()];
    }
}
""")
P("fix-the-typo", 12, "Fewest edits to fix a name", "Hard", "dp-2d", """
One edit inserts, deletes or replaces a single character. Return the fewest edits that turn `typed` into `actual`.
""", "edits(typed:str, actual:str)->int",
[["payrol","payroll"],["kitten","sitting"],["",""],["","abc"],["abc",""],["intention","execution"]], [1,3],
["If the last characters match, do they cost anything?",
 "If they don't, there are three possible last edits. Which smaller problem does each leave?",
 "t[i][j] = t[i-1][j-1] on a match. Otherwise 1 + min(delete t[i-1][j], insert t[i][j-1], replace t[i-1][j-1]). First row and column count up from 0."],
"It's the shared-history table with costs. Learn to name each neighbour: up is delete, left is insert, diagonal is replace. Interviewers often ask you to explain exactly that.",
"O(n · m) time, O(n · m) space (O(m) with one row)", """
def edits(typed, actual):
    n, m = len(typed), len(actual)
    t = [[i + j if i == 0 or j == 0 else 0 for j in range(m + 1)] for i in range(n + 1)]
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            if typed[i - 1] == actual[j - 1]:
                t[i][j] = t[i - 1][j - 1]
            else:
                t[i][j] = 1 + min(t[i - 1][j], t[i][j - 1], t[i - 1][j - 1])
    return t[n][m]
""", """
class Solution {
    int edits(String typed, String actual) {
        int n = typed.length(), m = actual.length();
        int[][] t = new int[n + 1][m + 1];
        for (int i = 0; i <= n; i++) t[i][0] = i;
        for (int j = 0; j <= m; j++) t[0][j] = j;
        for (int i = 1; i <= n; i++)
            for (int j = 1; j <= m; j++) {
                if (typed.charAt(i - 1) == actual.charAt(j - 1)) t[i][j] = t[i - 1][j - 1];
                else t[i][j] = 1 + Math.min(t[i - 1][j - 1], Math.min(t[i - 1][j], t[i][j - 1]));
            }
        return t[n][m];
    }
}
""")
# ---------------------------------------------------------------- practical extras, used in mock interviews
P("one-good-trade", 2, "One good trade", "Easy", "two-pointers", """
Given a stock's price each day, you may buy once and sell once on a later day. Return the most profit you can make, or `0` if no trade makes money.
""", "bestTrade(prices:int[])->int",
[[[7,1,5,3,6,4]],[[7,6,4]],[[]],[[3]],[[2,4,1]],[ints(1500,1,9999)]], [5,0],
["If you sell today, which day do you wish you'd bought?",
 "The cheapest day so far.",
 "Track the lowest price seen and the best (today - lowest)."],
"One pointer marks the best buy so far while the other scans sell days. You never need to look back further than the minimum.",
"O(n) time, O(1) space", """
def best_trade(prices):
    low, best = float("inf"), 0
    for p in prices:
        low = min(low, p)
        best = max(best, p - low)
    return best
""", """
class Solution {
    int bestTrade(int[] prices) {
        int low = Integer.MAX_VALUE, best = 0;
        for (int p : prices) {
            low = Math.min(low, p);
            best = Math.max(best, p - low);
        }
        return best;
    }
}
""")
P("robot-vacuum", 4, "Robot vacuum", "Medium", "simulation", """
A robot vacuum starts at the top-left cell, facing right. In `room`, `.` is floor and `#` is a wall. Commands: `F` moves one cell forward (ignored if a wall or the edge is in the way), `L` and `R` turn in place. Return `[row, col, cleaned]`, where `cleaned` counts the different cells visited, including the start. The start is always floor.
""", "vacuum(room:str[], commands:str)->int[]",
[[["..#","...","#.."],"FFRFLF"],[["."],"FLFLF"],[["...."],""],[["..",".."],"FRFRFRF"]], [[1,2,4],[0,0,1]],
["What is the robot's full state?",
 "Store directions so that a turn is simple arithmetic.",
 "List directions clockwise: right, down, left, up. R is +1 and L is +3, both mod 4. Keep visited cells in a set."],
"There's no trick algorithm here. Rounds like this grade clean state, small methods and handling new rules. After it passes, extend it: a battery that drains, or a charger to return to.",
"O(commands) time, O(cells visited) space", """
def vacuum(room, commands):
    moves = [(0, 1), (1, 0), (0, -1), (-1, 0)]   # clockwise from right
    r = c = facing = 0
    seen = {(0, 0)}
    for cmd in commands:
        if cmd == "R":
            facing = (facing + 1) % 4
        elif cmd == "L":
            facing = (facing + 3) % 4
        else:
            nr, nc = r + moves[facing][0], c + moves[facing][1]
            if 0 <= nr < len(room) and 0 <= nc < len(room[0]) and room[nr][nc] == ".":
                r, c = nr, nc
                seen.add((r, c))
    return [r, c, len(seen)]
""", """
class Solution {
    private static final int[][] MOVES = {{0, 1}, {1, 0}, {0, -1}, {-1, 0}}; // clockwise

    int[] vacuum(String[] room, String commands) {
        int r = 0, c = 0, facing = 0;
        Set<Integer> seen = new HashSet<>();
        int cols = room[0].length();
        seen.add(0);
        for (char cmd : commands.toCharArray()) {
            if (cmd == 'R') facing = (facing + 1) % 4;
            else if (cmd == 'L') facing = (facing + 3) % 4;
            else {
                int nr = r + MOVES[facing][0], nc = c + MOVES[facing][1];
                if (isFloor(room, nr, nc)) {
                    r = nr;
                    c = nc;
                    seen.add(r * cols + c);
                }
            }
        }
        return new int[]{r, c, seen.size()};
    }

    private boolean isFloor(String[] room, int r, int c) {
        return r >= 0 && c >= 0 && r < room.length && c < room[0].length() && room[r].charAt(c) == '.';
    }
}
""")
D("expiring-cache", 6, "Cache with expiring entries", "Medium", "design", """
Build a cache whose entries expire. `put(key, value, ttl, time)` stores a value that is live from `time` up to but not including `time + ttl`, replacing any earlier value and expiry. `get(key, time)` returns the live value or `-1`. `size(time)` returns how many entries are live. Times never go backwards.
""", "ExpiringCache", "", ["put(key:str, value:int, ttl:int, time:int)->void","get(key:str, time:int)->int","size(time:int)->int"],
[[[],["put",["a",1,5,0]],["get",["a",4]],["get",["a",5]],["put",["b",2,10,6]],["size",[7]]],
 [[],["put",["a",1,2,0]],["put",["a",9,10,1]],["get",["a",5]],["size",[5]],["size",[11]]]],
[[None,1,-1,None,1]],
["A map with an expiry per key handles get. What makes size awkward?",
 "You need to drop expired entries without scanning everything. Which entry expires first?",
 "Add a min-heap of (expiry, key). Before size, pop expired items, deleting from the map only if the stored expiry still matches."],
"The map is the truth and the heap is a to-do list for cleanup. When a key is overwritten its old heap entry goes stale, so check the expiry before deleting. Be ready to discuss cleanup on read versus a background thread.",
"O(log n) amortized put and size, O(1) get", """
import heapq

class ExpiringCache:
    def __init__(self):
        self.data, self.expiries = {}, []

    def put(self, key, value, ttl, time):
        self.data[key] = (value, time + ttl)
        heapq.heappush(self.expiries, (time + ttl, key))

    def get(self, key, time):
        value, expiry = self.data.get(key, (-1, 0))
        return value if expiry > time else -1

    def size(self, time):
        while self.expiries and self.expiries[0][0] <= time:
            expiry, key = heapq.heappop(self.expiries)
            if key in self.data and self.data[key][1] == expiry:
                del self.data[key]
        return len(self.data)
""", """
class ExpiringCache {
    private static class Entry {
        final String key; final int value, expiry;
        Entry(String key, int value, int expiry) { this.key = key; this.value = value; this.expiry = expiry; }
    }
    private final Map<String, Entry> data = new HashMap<>();
    private final PriorityQueue<Entry> expiries =
        new PriorityQueue<>((a, b) -> Integer.compare(a.expiry, b.expiry));

    ExpiringCache() {}

    void put(String key, int value, int ttl, int time) {
        Entry e = new Entry(key, value, time + ttl);
        data.put(key, e);
        expiries.add(e);
    }

    int get(String key, int time) {
        Entry e = data.get(key);
        return e != null && e.expiry > time ? e.value : -1;
    }

    int size(int time) {
        while (!expiries.isEmpty() && expiries.peek().expiry <= time) {
            Entry e = expiries.poll();
            data.remove(e.key, e);   // only if it's still the current entry
        }
        return data.size();
    }
}
""")
P("firewall-rules", 8, "Firewall rules", "Medium", "simulation", """
Each rule looks like `allow 10.0.0.0/8` or `deny 10.1.2.3/32`. The number after the slash says how many leading bits must match. Rules are checked in order and the first match decides. If none match, the address is denied. Return whether `ip` is allowed.
""", "isAllowed(rules:str[], ip:str)->bool",
[[["deny 10.1.0.0/16","allow 10.0.0.0/8"],"10.2.3.4"],[["deny 10.1.0.0/16","allow 10.0.0.0/8"],"10.1.9.9"],[[],"1.1.1.1"],[["allow 0.0.0.0/0"],"255.1.2.3"],[["allow 192.168.1.128/25"],"192.168.1.127"],[["allow 192.168.1.128/25"],"192.168.1.200"]], [True,False],
["What is an IPv4 address underneath?",
 "One 32-bit number. How do you compare only its first n bits?",
 "Turn both into numbers and shift right by 32 - bits. If they're equal, the rule matches."],
"Turning addresses into numbers makes the prefix check one shift. Watch /0: in Java, shifting an int by 32 does nothing, so use a long. Common follow-ups are huge rule lists (a trie on bits) and ranges of addresses.",
"O(rules) time, O(1) space", """
def is_allowed(rules, ip):
    def number(addr):
        n = 0
        for part in addr.split("."):
            n = n * 256 + int(part)
        return n
    target = number(ip)
    for rule in rules:
        action, block = rule.split(" ")
        base, bits = block.split("/")
        shift = 32 - int(bits)
        if target >> shift == number(base) >> shift:
            return action == "allow"
    return False
""", """
class Solution {
    boolean isAllowed(String[] rules, String ip) {
        long target = number(ip);
        for (String rule : rules) {
            String[] parts = rule.split("[ /]");
            int shift = 32 - Integer.parseInt(parts[2]);
            if (target >> shift == number(parts[1]) >> shift) return parts[0].equals("allow");
        }
        return false;
    }

    private long number(String addr) {
        long n = 0;
        for (String part : addr.split("\\\\.")) n = n * 256 + Integer.parseInt(part);
        return n;
    }
}
""")
EXTRAS = {"one-good-trade","robot-vacuum","expiring-cache","firewall-rules"}
