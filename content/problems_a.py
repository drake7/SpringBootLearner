import random
from ._p import P, D
R = random.Random(7)
def ints(n, a, b): return [R.randint(a, b) for _ in range(n)]

# ---------------------------------------------------------------- week 1
P("first-repeat-charge", 1, "First repeated charge", "Easy", "hashing", """
A payment log lists transaction ids in the order they arrived. Return the first id that shows up for a second time, meaning the id whose repeat comes earliest in the log. Return `-1` if every id is unique.
""", "firstRepeat(ids:int[])->int",
[[[4,9,2,9,4]],[[1,2,3]],[[]],[[5,5]],[[1,2,3,2,1]],[list(range(1500))+[700]]], [9,-1],
["What would you need to remember about the ids you have already seen?",
 "Comparing every pair is O(n²). Which structure answers \"have I seen this?\" in O(1)?",
 "Walk once with a set. If the id is already in the set, return it. Otherwise add it."],
"The repeat that comes earliest is the first time a left-to-right scan meets an id it already holds. A set turns that check into O(1), so one pass is enough.",
"O(n) time, O(n) space", """
def first_repeat(ids):
    seen = set()
    for x in ids:
        if x in seen:
            return x
        seen.add(x)
    return -1
""", """
class Solution {
    int firstRepeat(int[] ids) {
        Set<Integer> seen = new HashSet<>();
        for (int x : ids) {
            if (!seen.add(x)) return x;
        }
        return -1;
    }
}
""")
P("pair-to-balance", 1, "Pair that settles the balance", "Easy", "hashing", """
You have a list of invoice amounts and a balance to settle with exactly two of them. Return the positions of the two invoices that add up to `balance`, smaller position first. Exactly one such pair exists. You can't use the same position twice.
""", "pairToBalance(amounts:int[], balance:int)->int[]",
[[[30,12,45,8],20],[[3,3],6],[[-5,2,9,11],4],[[0,4,3,0],0],[list(range(1,1200)),2397]], [[1,3],[0,1]],
["Fix one invoice. What exact amount must the other one be?",
 "Can you look that amount up instead of scanning for it?",
 "Keep a map from amount to position. For each amount, check whether balance minus amount is already in the map."],
"Each amount has exactly one partner value. Storing earlier amounts in a map lets you check for the partner before adding the current one, which also stops you using the same position twice.",
"O(n) time, O(n) space", """
def pair_to_balance(amounts, balance):
    where = {}
    for i, a in enumerate(amounts):
        if balance - a in where:
            return [where[balance - a], i]
        where[a] = i
    return []
""", """
class Solution {
    int[] pairToBalance(int[] amounts, int balance) {
        Map<Integer, Integer> where = new HashMap<>();
        for (int i = 0; i < amounts.length; i++) {
            Integer j = where.get(balance - amounts[i]);
            if (j != null) return new int[]{j, i};
            where.put(amounts[i], i);
        }
        return new int[0];
    }
}
""")
P("group-scrambled-tags", 1, "Group scrambled tags", "Medium", "hashing", """
Two tags belong together if one is a rearrangement of the other's letters. Group the tags. The order of the groups, and of the tags inside a group, doesn't matter. Tags use lowercase letters only.
""", "groupTags(tags:str[])->L<L<str>>",
[[["tea","ops","eat","pos","dev"]],[[""]],[["a"]],[["ab","ba","abc","cab","bca","zz"]],[["aab","aba","abb"]]], [[["tea","eat"],["ops","pos"],["dev"]]],
["What stays the same when you rearrange a word's letters?",
 "Turn that unchanging thing into a map key.",
 "Use the sorted letters as the key and append each tag to the list under its key."],
"Rearrangements share the same sorted letters, so sorted letters make a canonical key. This \"normalize, then group by key\" move solves many grouping questions.",
"O(n · k log k) time for tags of length k, O(n · k) space", """
def group_tags(tags):
    groups = {}
    for t in tags:
        groups.setdefault("".join(sorted(t)), []).append(t)
    return list(groups.values())
""", """
class Solution {
    List<List<String>> groupTags(String[] tags) {
        Map<String, List<String>> groups = new HashMap<>();
        for (String t : tags) {
            char[] c = t.toCharArray();
            Arrays.sort(c);
            groups.computeIfAbsent(new String(c), k -> new ArrayList<>()).add(t);
        }
        return new ArrayList<>(groups.values());
    }
}
""", cmp="deep")
P("top-followed", 1, "Most-followed accounts", "Medium", "hashing", """
A feed of follow events lists the account that was followed each time. Return the `k` accounts with the most follows, highest first. If two accounts tie, the alphabetically smaller name comes first. `k` is never larger than the number of different accounts.
""", "topFollowed(events:str[], k:int)->L<str>",
[[["mia","leo","mia","zoe","leo","mia"],2],[["b","a"],1],[["x"],1],[["d","c","b","a","d","c","b","d","c","d"],3],[["u%d"%(i%7) for i in range(400)],4]], [["mia","leo"],["a"]],
["Split it into two jobs: counting, then ranking.",
 "Count with a map. How do you rank with two rules at once?",
 "Sort names by (count descending, name ascending) and take k. Follow-up: a heap of size k avoids sorting everything."],
"A map gives counts in one pass. Sorting with a two-part key handles ties cleanly. In an interview, mention the size-k heap, which is better when k is much smaller than the number of accounts.",
"O(n + m log m) time for m accounts, O(m) space", """
def top_followed(events, k):
    count = {}
    for e in events:
        count[e] = count.get(e, 0) + 1
    return sorted(count, key=lambda name: (-count[name], name))[:k]
""", """
class Solution {
    List<String> topFollowed(String[] events, int k) {
        Map<String, Integer> count = new HashMap<>();
        for (String e : events) count.merge(e, 1, Integer::sum);
        List<String> names = new ArrayList<>(count.keySet());
        names.sort((a, b) -> {
            int byCount = Integer.compare(count.get(b), count.get(a));
            return byCount != 0 ? byCount : a.compareTo(b);
        });
        return new ArrayList<>(names.subList(0, k));
    }
}
""")
# ---------------------------------------------------------------- week 2
P("mirror-handle", 2, "Mirror handle", "Easy", "two-pointers", """
A handle is a mirror if it reads the same both ways once you ignore case and anything that isn't a letter or digit. Return whether `handle` is a mirror. A handle with no letters or digits counts as a mirror.
""", "isMirror(handle:str)->bool",
[["Never_odd.or-even"],["deepak"],[""],["__"],["0P"],["ab_a"]], [True,False],
["Which two characters should you compare first?",
 "You don't need a cleaned copy. Skip the characters that don't count.",
 "Move left and right inward. Skip non-alphanumerics on each side, compare lowercase, stop when they cross."],
"Two pointers from the ends compare each pair once. Skipping in place keeps extra space at O(1), which is the usual follow-up.",
"O(n) time, O(1) space", """
def is_mirror(handle):
    l, r = 0, len(handle) - 1
    while l < r:
        if not handle[l].isalnum():
            l += 1
        elif not handle[r].isalnum():
            r -= 1
        elif handle[l].lower() != handle[r].lower():
            return False
        else:
            l += 1
            r -= 1
    return True
""", """
class Solution {
    boolean isMirror(String handle) {
        int l = 0, r = handle.length() - 1;
        while (l < r) {
            char a = handle.charAt(l), b = handle.charAt(r);
            if (!Character.isLetterOrDigit(a)) l++;
            else if (!Character.isLetterOrDigit(b)) r--;
            else if (Character.toLowerCase(a) != Character.toLowerCase(b)) return false;
            else { l++; r--; }
        }
        return true;
    }
}
""")
P("merge-two-logs", 2, "Merge two sorted logs", "Easy", "two-pointers", """
Two services each keep a log of timestamps in ascending order. Return one ascending list with every timestamp from both, duplicates included.
""", "mergeLogs(a:int[], b:int[])->int[]",
[[[1,4,9],[2,4,10]],[[],[3]],[[],[]],[[5,6],[1,2]],[sorted(ints(800,0,9999)),sorted(ints(700,0,9999))]], [[1,2,4,4,9,10],[3]],
["Where can the smallest remaining timestamp be?",
 "It's always at the front of one of the logs. Keep one pointer in each.",
 "Take the smaller front value and advance that pointer. When one log runs out, copy the rest of the other."],
"Because both logs are sorted, only the two front values compete for the next slot. This merge step is the core of merge sort and of merging many sorted files.",
"O(n + m) time, O(n + m) output", """
def merge_logs(a, b):
    out, i, j = [], 0, 0
    while i < len(a) and j < len(b):
        if a[i] <= b[j]:
            out.append(a[i])
            i += 1
        else:
            out.append(b[j])
            j += 1
    return out + a[i:] + b[j:]
""", """
class Solution {
    int[] mergeLogs(int[] a, int[] b) {
        int[] out = new int[a.length + b.length];
        int i = 0, j = 0, k = 0;
        while (i < a.length && j < b.length) {
            out[k++] = a[i] <= b[j] ? a[i++] : b[j++];
        }
        while (i < a.length) out[k++] = a[i++];
        while (j < b.length) out[k++] = b[j++];
        return out;
    }
}
""")
P("zero-triples", 2, "Triples that cancel out", "Medium", "two-pointers", """
Ledger adjustments can be positive or negative. Return every different set of three adjustments (from three different positions) that sums to zero. Don't repeat a triple with the same values. Any order is fine.
""", "zeroTriples(nums:int[])->L<L<int>>",
[[[-4,1,3,-1,0,1]],[[0,0,0,0]],[[1,2,3]],[[]],[[-2,0,1,1,2]],[ints(120,-40,40)]], [[[-4,1,3],[-1,0,1]],[[0,0,0]]],
["Fix one number. What problem is left for the other two?",
 "If the list is sorted, finding a pair with a given sum takes one inward sweep.",
 "Sort. For each i, sweep l and r for a sum of -nums[i]. Skip equal values at i, and at l after a hit, to avoid repeats."],
"Sorting turns the inner search into a linear sweep: a sum that's too small moves l, one that's too big moves r. Sorting also puts duplicates side by side, so skipping them is easy.",
"O(n²) time, O(1) extra space besides sorting", """
def zero_triples(nums):
    nums = sorted(nums)
    out = []
    for i in range(len(nums) - 2):
        if i and nums[i] == nums[i - 1]:
            continue
        l, r = i + 1, len(nums) - 1
        while l < r:
            s = nums[i] + nums[l] + nums[r]
            if s < 0:
                l += 1
            elif s > 0:
                r -= 1
            else:
                out.append([nums[i], nums[l], nums[r]])
                l += 1
                while l < r and nums[l] == nums[l - 1]:
                    l += 1
    return out
""", """
class Solution {
    List<List<Integer>> zeroTriples(int[] nums) {
        Arrays.sort(nums);
        List<List<Integer>> out = new ArrayList<>();
        for (int i = 0; i < nums.length - 2; i++) {
            if (i > 0 && nums[i] == nums[i - 1]) continue;
            int l = i + 1, r = nums.length - 1;
            while (l < r) {
                int s = nums[i] + nums[l] + nums[r];
                if (s < 0) l++;
                else if (s > 0) r--;
                else {
                    out.add(Arrays.asList(nums[i], nums[l], nums[r]));
                    l++;
                    while (l < r && nums[l] == nums[l - 1]) l++;
                }
            }
        }
        return out;
    }
}
""", cmp="deep")
P("rain-barrel-walls", 2, "Widest rain catcher", "Medium", "two-pointers", """
Panels stand in a row, one unit apart, with the given heights. Pick two panels to hold a sheet of water between them. The water is as high as the shorter panel. Return the largest area you can hold.
""", "maxWater(heights:int[])->int",
[[[3,1,6,2,5]],[[1,1]],[[4,3,2,1,4]],[[1,2,4,3]],[ints(1500,1,1000)]], [12,1],
["Start with the widest pair. What limits its area?",
 "Which panel could you move without throwing away a better answer?",
 "Move the shorter side inward. Keeping it could only give less width with the same height limit."],
"With the shorter panel fixed, every narrower choice has the same height limit or a lower one, so it can never win. That proof is why it's safe to drop the shorter side, and interviewers ask for it.",
"O(n) time, O(1) space", """
def max_water(heights):
    l, r, best = 0, len(heights) - 1, 0
    while l < r:
        best = max(best, (r - l) * min(heights[l], heights[r]))
        if heights[l] < heights[r]:
            l += 1
        else:
            r -= 1
    return best
""", """
class Solution {
    int maxWater(int[] heights) {
        int l = 0, r = heights.length - 1, best = 0;
        while (l < r) {
            best = Math.max(best, (r - l) * Math.min(heights[l], heights[r]));
            if (heights[l] < heights[r]) l++;
            else r--;
        }
        return best;
    }
}
""")
# ---------------------------------------------------------------- week 3
P("busiest-stretch", 3, "Busiest stretch", "Easy", "sliding-window", """
Given requests per minute and a window length `k`, return the most requests seen in any `k` minutes in a row. `k` is at least 1 and at most the length of the list.
""", "busiest(reqs:int[], k:int)->int",
[[[2,7,1,8,3],2],[[5],1],[[1,2,3],3],[[0,0,0],2],[ints(1800,0,500),60]], [11,5],
["How different are two neighbouring windows?",
 "Only one value enters and one leaves.",
 "Sum the first k. Then slide: add reqs[i], subtract reqs[i-k], and track the maximum."],
"Neighbouring windows share k-1 values, so recomputing each sum wastes work. Updating by one add and one subtract makes each step O(1).",
"O(n) time, O(1) space", """
def busiest(reqs, k):
    total = sum(reqs[:k])
    best = total
    for i in range(k, len(reqs)):
        total += reqs[i] - reqs[i - k]
        best = max(best, total)
    return best
""", """
class Solution {
    int busiest(int[] reqs, int k) {
        int total = 0;
        for (int i = 0; i < k; i++) total += reqs[i];
        int best = total;
        for (int i = k; i < reqs.length; i++) {
            total += reqs[i] - reqs[i - k];
            best = Math.max(best, total);
        }
        return best;
    }
}
""")
P("longest-fresh-run", 3, "Longest run without a repeat", "Medium", "sliding-window", """
A playlist is a string where each character is a song. Return the length of the longest stretch with no song played twice.
""", "longestFresh(playlist:str)->int",
[["abcabdeb"],["aaaa"],[""],["abba"],["dvdf"],["abcdefghijklmnopqrstuvwxyz"*30]], [5,1],
["Grow a window to the right. When does it stop being valid?",
 "When a repeat enters, where must the left edge move to?",
 "Remember each song's last position. On a repeat inside the window, jump left to last position + 1. Never move left backwards."],
"The window always holds unique songs. Storing last positions lets left jump straight past the earlier copy. The `last >= left` check matters: without it, `abba` moves left backwards.",
"O(n) time, O(alphabet) space", """
def longest_fresh(playlist):
    last, left, best = {}, 0, 0
    for right, song in enumerate(playlist):
        if last.get(song, -1) >= left:
            left = last[song] + 1
        last[song] = right
        best = max(best, right - left + 1)
    return best
""", """
class Solution {
    int longestFresh(String playlist) {
        Map<Character, Integer> last = new HashMap<>();
        int left = 0, best = 0;
        for (int right = 0; right < playlist.length(); right++) {
            char song = playlist.charAt(right);
            if (last.getOrDefault(song, -1) >= left) left = last.get(song) + 1;
            last.put(song, right);
            best = Math.max(best, right - left + 1);
        }
        return best;
    }
}
""")
P("ledger-streaks", 3, "Ledger stretches that hit a target", "Medium", "sliding-window", """
Daily net amounts can be positive, zero or negative. Return how many consecutive stretches of days add up to exactly `target`.
""", "countStreaks(net:int[], target:int)->int",
[[[2,-1,2,1],3],[[1,1,1],2],[[0,0],0],[[5],1],[[3,4,-7,1,3,3,1,-4],7],[ints(1500,-5,5),4]], [2,2],
["Why does a normal sliding window fail when amounts can be negative?",
 "A stretch's sum is one running total minus an earlier running total.",
 "Keep a map of how often each running total has appeared, starting with {0: 1}. At each day add count[total - target]."],
"Growing a window no longer means growing its sum, so the window rule breaks. Prefix sums fix that: a stretch ending today sums to target exactly when an earlier total equals total minus target. The starting `{0: 1}` covers stretches from day one.",
"O(n) time, O(n) space", """
def count_streaks(net, target):
    seen, total, count = {0: 1}, 0, 0
    for x in net:
        total += x
        count += seen.get(total - target, 0)
        seen[total] = seen.get(total, 0) + 1
    return count
""", """
class Solution {
    int countStreaks(int[] net, int target) {
        Map<Integer, Integer> seen = new HashMap<>();
        seen.put(0, 1);
        int total = 0, count = 0;
        for (int x : net) {
            total += x;
            count += seen.getOrDefault(total - target, 0);
            seen.merge(total, 1, Integer::sum);
        }
        return count;
    }
}
""")
D("rolling-rate-limiter", 3, "Rolling rate limiter", "Medium", "sliding-window", """
Build a limiter that lets each client make at most `limit` allowed requests in any rolling window of `window` seconds. `allow(client, time)` returns whether the request goes through. A request at time `t` still counts at `t + window - 1` and stops counting at `t + window`. Rejected requests don't count. Times never go backwards.
""", "RateLimiter", "limit:int, window:int", ["allow(client:str, time:int)->bool"],
[[[2,10],["allow",["a",1]],["allow",["a",2]],["allow",["a",3]],["allow",["b",3]],["allow",["a",11]]],
 [[1,1],["allow",["x",5]],["allow",["x",5]],["allow",["x",6]]],
 [[3,5]]+[["allow",["u%d"%(i%2),i//2]] for i in range(60)]],
[[True,True,False,True,True]],
["What do you need to remember per client?",
 "Old requests expire in the order they arrived. Which structure removes from the front cheaply?",
 "Keep a queue of allowed times per client. Drop times <= time - window, then allow if the queue has fewer than limit entries."],
"A queue per client holds only allowed requests still inside the window. Each time is added and removed once, so the cost averages out to O(1). Good follow-ups to practise saying aloud: thread safety, memory per client, and how a token bucket would differ.",
"O(1) amortized per call, O(clients · limit) space", """
from collections import deque

class RateLimiter:
    def __init__(self, limit, window):
        self.limit, self.window = limit, window
        self.times = {}

    def allow(self, client, time):
        q = self.times.setdefault(client, deque())
        while q and q[0] <= time - self.window:
            q.popleft()
        if len(q) >= self.limit:
            return False
        q.append(time)
        return True
""", """
class RateLimiter {
    private final int limit, window;
    private final Map<String, Deque<Integer>> times = new HashMap<>();

    RateLimiter(int limit, int window) {
        this.limit = limit;
        this.window = window;
    }

    boolean allow(String client, int time) {
        Deque<Integer> q = times.computeIfAbsent(client, c -> new ArrayDeque<>());
        while (!q.isEmpty() && q.peekFirst() <= time - window) q.pollFirst();
        if (q.size() >= limit) return false;
        q.addLast(time);
        return true;
    }
}
""")
# ---------------------------------------------------------------- week 4
P("bracket-check", 4, "Config bracket check", "Easy", "stack", """
A config line contains only the characters `()[]{}`. Return whether every bracket is closed by the right type in the right order. An empty line is valid.
""", "bracketsOk(line:str)->bool",
[["{[()]}[]"],["([)]"],[""],["("],["]"],["(("+"[]"*300+"))"]], [True,False],
["When you meet a closing bracket, which opener must it match?",
 "The most recent unmatched one. Which structure gives you the most recent item?",
 "Push openers. On a closer, the top must be its partner. At the end the stack must be empty."],
"Nesting means the last bracket opened is the first closed, which is exactly a stack. Two easy misses: a closer with an empty stack, and leftover openers at the end.",
"O(n) time, O(n) space", """
def brackets_ok(line):
    partner = {")": "(", "]": "[", "}": "{"}
    stack = []
    for c in line:
        if c not in partner:
            stack.append(c)
        elif not stack or stack.pop() != partner[c]:
            return False
    return not stack
""", """
class Solution {
    boolean bracketsOk(String line) {
        Deque<Character> stack = new ArrayDeque<>();
        for (char c : line.toCharArray()) {
            if (c == '(') stack.push(')');
            else if (c == '[') stack.push(']');
            else if (c == '{') stack.push('}');
            else if (stack.isEmpty() || stack.pop() != c) return false;
        }
        return stack.isEmpty();
    }
}
""")
P("next-busier-day", 4, "Days until a busier day", "Medium", "stack", """
Given daily order counts, return for each day how many days you wait until a day with strictly more orders. Use `0` if there never is one.
""", "daysUntilBusier(orders:int[])->int[]",
[[[5,3,4,8,2]],[[9,8,7]],[[1]],[[2,2,3]],[ints(1500,1,1000)]], [[3,1,1,0,0],[0,0,0]],
["Which days are still waiting for an answer at any moment?",
 "Waiting days always have falling (or equal) counts. Why?",
 "Keep a stack of waiting day indexes. While today beats the top, pop it and record the gap. Then push today."],
"A day stays on the stack until something bigger arrives. Each day is pushed and popped at most once, so the inner loop totals O(n). This is the monotonic stack, and \"next greater element\" is its signature.",
"O(n) time, O(n) space", """
def days_until_busier(orders):
    wait, stack = [0] * len(orders), []
    for day, n in enumerate(orders):
        while stack and orders[stack[-1]] < n:
            earlier = stack.pop()
            wait[earlier] = day - earlier
        stack.append(day)
    return wait
""", """
class Solution {
    int[] daysUntilBusier(int[] orders) {
        int[] wait = new int[orders.length];
        Deque<Integer> stack = new ArrayDeque<>();
        for (int day = 0; day < orders.length; day++) {
            while (!stack.isEmpty() && orders[stack.peek()] < orders[day]) {
                int earlier = stack.pop();
                wait[earlier] = day - earlier;
            }
            stack.push(day);
        }
        return wait;
    }
}
""")
P("expand-template", 4, "Expand a template", "Medium", "stack", """
A template uses `n[text]` to mean `text` repeated `n` times, and these can nest. Letters outside brackets are kept as they are. Return the expanded string. The input is always valid and `n` is at least 1.
""", "expand(tpl:str)->str",
[["2[ab]c"],["3[a2[b]]"],["xyz"],["10[z]"],["2[a]3[b]"],["2[2[2[q]w]e]"]], ["ababc","abbabbabb"],
["What must you remember when you step inside a bracket?",
 "Save the text built so far and the repeat count, then start fresh.",
 "On `[` push (text so far, count) and reset both. On `]` pop and set text = saved + current * count. Counts can have several digits."],
"Each bracket is a paused context, so a stack of (text, count) works like a call stack. A recursive solution is the same idea. Watch for multi-digit counts.",
"O(output length) time and space", """
def expand(tpl):
    stack, text, n = [], "", 0
    for c in tpl:
        if c.isdigit():
            n = n * 10 + int(c)
        elif c == "[":
            stack.append((text, n))
            text, n = "", 0
        elif c == "]":
            before, times = stack.pop()
            text = before + text * times
        else:
            text += c
    return text
""", """
class Solution {
    String expand(String tpl) {
        Deque<StringBuilder> texts = new ArrayDeque<>();
        Deque<Integer> counts = new ArrayDeque<>();
        StringBuilder text = new StringBuilder();
        int n = 0;
        for (char c : tpl.toCharArray()) {
            if (Character.isDigit(c)) n = n * 10 + (c - '0');
            else if (c == '[') {
                texts.push(text);
                counts.push(n);
                text = new StringBuilder();
                n = 0;
            } else if (c == ']') {
                StringBuilder before = texts.pop();
                before.append(text.toString().repeat(counts.pop()));
                text = before;
            } else text.append(c);
        }
        return text.toString();
    }
}
""")
P("largest-billboard", 4, "Largest billboard", "Hard", "stack", """
Buildings of width 1 stand side by side with the given heights. A billboard is a rectangle that must sit fully in front of the buildings, along a run of neighbours. Return the largest area possible.
""", "largestBillboard(heights:int[])->int",
[[[2,4,5,1,3]],[[3,3,3]],[[]],[[6]],[[2,1,2]],[ints(1500,0,800)]], [8,9],
["For a billboard as tall as building i, how far can it stretch each way?",
 "It stops at the first shorter building on each side. Week 4 has a tool for that.",
 "Keep a stack of rising heights. When a shorter one arrives, pop: the popped height stretches from the new top + 1 to the current index - 1. Add a 0 at the end to flush."],
"When a building is popped, the current index is its first shorter neighbour on the right and the new top is the one on the left. That gives its full width in O(1). The closing 0 forces every building out.",
"O(n) time, O(n) space", """
def largest_billboard(heights):
    stack, best = [], 0
    for i, h in enumerate(heights + [0]):
        while stack and heights[stack[-1]] >= h:
            tall = heights[stack.pop()]
            left = stack[-1] + 1 if stack else 0
            best = max(best, tall * (i - left))
        stack.append(i)
    return best
""", """
class Solution {
    int largestBillboard(int[] heights) {
        Deque<Integer> stack = new ArrayDeque<>();
        int best = 0;
        for (int i = 0; i <= heights.length; i++) {
            int h = i == heights.length ? 0 : heights[i];
            while (!stack.isEmpty() && heights[stack.peek()] >= h) {
                int tall = heights[stack.pop()];
                int left = stack.isEmpty() ? 0 : stack.peek() + 1;
                best = Math.max(best, tall * (i - left));
            }
            stack.push(i);
        }
        return best;
    }
}
""")
# ---------------------------------------------------------------- week 5
P("first-at-least", 5, "First timestamp at or after", "Easy", "binary-search", """
Timestamps are sorted in ascending order and may repeat. Return the first position whose value is at least `t`. If there isn't one, return the length of the list.
""", "firstAtLeast(times:int[], t:int)->int",
[[[2,5,5,9],5],[[1,2],7],[[],3],[[4],1],[[1,1,1],1],[sorted(ints(2000,0,5000)),2500]], [1,2],
["Every position is either \"too small\" or \"big enough\". How are those two groups arranged?",
 "You want the edge between them. Keep it inside [lo, hi).",
 "While lo < hi: if times[mid] < t then lo = mid + 1, else hi = mid. Return lo."],
"Think of the list as no, no, no, yes, yes. This loop always keeps the first yes inside the range and shrinks it. Learn this one version well and reuse it everywhere, instead of juggling `<=` variants.",
"O(log n) time, O(1) space", """
def first_at_least(times, t):
    lo, hi = 0, len(times)
    while lo < hi:
        mid = (lo + hi) // 2
        if times[mid] < t:
            lo = mid + 1
        else:
            hi = mid
    return lo
""", """
class Solution {
    int firstAtLeast(int[] times, int t) {
        int lo = 0, hi = times.length;
        while (lo < hi) {
            int mid = lo + (hi - lo) / 2;
            if (times[mid] < t) lo = mid + 1;
            else hi = mid;
        }
        return lo;
    }
}
""")
P("rotated-ring", 5, "Search a rotated ring", "Medium", "binary-search", """
Server ids were sorted ascending, then the list was rotated by an unknown amount. All ids are different. Return the position of `id`, or `-1` if it isn't there. Aim for better than a full scan.
""", "searchRing(ids:int[], id:int)->int",
[[[7,9,12,1,4],1],[[7,9,12,1,4],5],[[1],1],[[],2],[[3,1],1],[[5,1,3],5],[list(range(1000,2000))+list(range(0,900)),450]], [3,-1],
["Cut the ring in half. What is always true of at least one half?",
 "One half is properly sorted. You can tell if the id lies in it by checking its two ends.",
 "If ids[lo] <= ids[mid], the left half is sorted. If id is within it go left, else right. Mirror this for the other case."],
"The rotation point falls in only one half, so the other half is sorted and easy to test. Each step still discards half the range.",
"O(log n) time, O(1) space", """
def search_ring(ids, id):
    lo, hi = 0, len(ids) - 1
    while lo <= hi:
        mid = (lo + hi) // 2
        if ids[mid] == id:
            return mid
        if ids[lo] <= ids[mid]:
            if ids[lo] <= id < ids[mid]:
                hi = mid - 1
            else:
                lo = mid + 1
        else:
            if ids[mid] < id <= ids[hi]:
                lo = mid + 1
            else:
                hi = mid - 1
    return -1
""", """
class Solution {
    int searchRing(int[] ids, int id) {
        int lo = 0, hi = ids.length - 1;
        while (lo <= hi) {
            int mid = lo + (hi - lo) / 2;
            if (ids[mid] == id) return mid;
            if (ids[lo] <= ids[mid]) {
                if (ids[lo] <= id && id < ids[mid]) hi = mid - 1;
                else lo = mid + 1;
            } else {
                if (ids[mid] < id && id <= ids[hi]) lo = mid + 1;
                else hi = mid - 1;
            }
        }
        return -1;
    }
}
""")
P("smallest-batch-limit", 5, "Smallest batch limit", "Medium", "binary-search", """
Jobs must run in order, split into at most `days` consecutive batches, one batch a day. Find the smallest daily limit so that no batch's total size goes over it. Every job has size at least 1 and `days` is at least 1.
""", "smallestLimit(jobs:int[], days:int)->int",
[[[3,2,4,1,5],3],[[10],1],[[1,1,1,1],4],[[7,2,5,10,8],2],[ints(1200,1,300),25]], [5,10],
["If someone gave you a limit, could you check quickly whether it works?",
 "If a limit works, does every larger limit work too?",
 "Binary search the limit between max(jobs) and sum(jobs). For each guess, count the days greedily."],
"This is binary search on the answer. The check is \"too low, too low, works, works\", so the first working limit is an edge you can search for. Spot it from the words \"smallest X such that\".",
"O(n log(sum)) time, O(1) space", """
def smallest_limit(jobs, days):
    def days_needed(limit):
        used, load = 1, 0
        for j in jobs:
            if load + j > limit:
                used += 1
                load = 0
            load += j
        return used

    lo, hi = max(jobs), sum(jobs)
    while lo < hi:
        mid = (lo + hi) // 2
        if days_needed(mid) <= days:
            hi = mid
        else:
            lo = mid + 1
    return lo
""", """
class Solution {
    int smallestLimit(int[] jobs, int days) {
        int lo = 0, hi = 0;
        for (int j : jobs) { lo = Math.max(lo, j); hi += j; }
        while (lo < hi) {
            int mid = lo + (hi - lo) / 2;
            if (daysNeeded(jobs, mid) <= days) hi = mid;
            else lo = mid + 1;
        }
        return lo;
    }

    private int daysNeeded(int[] jobs, int limit) {
        int used = 1, load = 0;
        for (int j : jobs) {
            if (load + j > limit) { used++; load = 0; }
            load += j;
        }
        return used;
    }
}
""")
D("versioned-settings", 5, "Versioned settings store", "Medium", "binary-search", """
Build a store that remembers history. `set(key, value, time)` saves a value. `get(key, time)` returns the value that was in force at `time`: the one with the latest set time not after `time`. Return an empty string if there's none. For each key, set times strictly increase.
""", "SettingsStore", "", ["set(key:str, value:str, time:int)->void","get(key:str, time:int)->str"],
[[[],["set",["mode","dark",3]],["get",["mode",3]],["get",["mode",9]],["set",["mode","light",7]],["get",["mode",6]],["get",["mode",7]],["get",["mode",1]]],
 [[],["get",["none",5]]],
 [[]]+[["set",["k","v%d"%i,i*3]] for i in range(40)]+[["get",["k",t]] for t in (0,1,58,117,500)]],
[[None,"dark","dark",None,"dark","light",""]],
["Set times increase, so what do you know about each key's history list?",
 "It's already sorted. You want the last entry with time <= the query.",
 "Find the first entry with time > the query, then step back one."],
"Appending keeps each key's history sorted for free, so lookups can binary search. \"Last one not after t\" is just \"first one after t\" minus one.",
"O(1) set, O(log n) get", """
class SettingsStore:
    def __init__(self):
        self.history = {}

    def set(self, key, value, time):
        self.history.setdefault(key, []).append((time, value))

    def get(self, key, time):
        h = self.history.get(key, [])
        lo, hi = 0, len(h)
        while lo < hi:
            mid = (lo + hi) // 2
            if h[mid][0] <= time:
                lo = mid + 1
            else:
                hi = mid
        return h[lo - 1][1] if lo else ""
""", """
class SettingsStore {
    private static class Entry {
        final int time; final String value;
        Entry(int time, String value) { this.time = time; this.value = value; }
    }
    private final Map<String, List<Entry>> history = new HashMap<>();

    SettingsStore() {}

    void set(String key, String value, int time) {
        history.computeIfAbsent(key, k -> new ArrayList<>()).add(new Entry(time, value));
    }

    String get(String key, int time) {
        List<Entry> h = history.getOrDefault(key, new ArrayList<>());
        int lo = 0, hi = h.size();
        while (lo < hi) {
            int mid = lo + (hi - lo) / 2;
            if (h.get(mid).time <= time) lo = mid + 1;
            else hi = mid;
        }
        return lo == 0 ? "" : h.get(lo - 1).value;
    }
}
""")
# ---------------------------------------------------------------- week 6
P("reverse-queue", 6, "Reverse a linked queue", "Easy", "linked-list", """
Reverse a singly linked list and return its new head. Change the links, don't copy the values.
""", "reverseList(head:List)->List",
[[[1,2,3,4]],[[]],[[7]],[[1,2]],[list(range(900))]], [[4,3,2,1],[]],
["When you flip a node's link, what do you lose?",
 "Save the next node before you overwrite the link.",
 "Carry prev and cur. Save nxt = cur.next, point cur.next at prev, then move both forward. Return prev."],
"Three names are enough: prev, cur and nxt. Order matters: save, flip, advance. Write this until it's automatic, because many list problems contain it.",
"O(n) time, O(1) space", """
def reverse_list(head):
    prev, cur = None, head
    while cur:
        nxt = cur.next
        cur.next = prev
        prev, cur = cur, nxt
    return prev
""", """
class Solution {
    ListNode reverseList(ListNode head) {
        ListNode prev = null, cur = head;
        while (cur != null) {
            ListNode nxt = cur.next;
            cur.next = prev;
            prev = cur;
            cur = nxt;
        }
        return prev;
    }
}
""")
P("merge-playlists", 6, "Merge two sorted playlists", "Easy", "linked-list", """
Two linked lists are each sorted ascending. Splice their nodes into one sorted list and return its head.
""", "mergeLists(a:List, b:List)->List",
[[[1,3,8],[2,3]],[[],[]],[[],[4]],[[5],[1,2]],[sorted(ints(400,0,900)),sorted(ints(300,0,900))]], [[1,2,3,3,8],[]],
["You solved this for arrays in week 2. What's different here?",
 "The awkward part is the first node. A dummy node removes that special case.",
 "Start at a dummy. Attach the smaller head each time and advance. Attach whatever is left at the end."],
"A dummy head means you never ask \"is this the first node?\". Reach for one whenever the head of the result isn't known up front.",
"O(n + m) time, O(1) space", """
def merge_lists(a, b):
    dummy = tail = ListNode(0)
    while a and b:
        if a.val <= b.val:
            tail.next, a = a, a.next
        else:
            tail.next, b = b, b.next
        tail = tail.next
    tail.next = a or b
    return dummy.next
""", """
class Solution {
    ListNode mergeLists(ListNode a, ListNode b) {
        ListNode dummy = new ListNode(0), tail = dummy;
        while (a != null && b != null) {
            if (a.val <= b.val) { tail.next = a; a = a.next; }
            else { tail.next = b; b = b.next; }
            tail = tail.next;
        }
        tail.next = a != null ? a : b;
        return dummy.next;
    }
}
""")
P("drop-from-end", 6, "Drop the nth from the end", "Medium", "linked-list", """
Remove the `n`th node counting from the end of a linked list and return the head. `n` is always valid. Try to do it in one pass.
""", "dropFromEnd(head:List, n:int)->List",
[[[1,2,3,4,5],2],[[1],1],[[1,2],2],[[1,2],1],[list(range(600)),600]], [[1,2,3,5],[]],
["How could two pointers tell you that you're n nodes from the end?",
 "Keep a fixed gap between them.",
 "Start both at a dummy. Move fast n + 1 steps ahead, then move both until fast is null. slow sits just before the node to drop."],
"A gap of n + 1 leaves slow on the node before the target, which is the one you need for unlinking. The dummy covers removing the head.",
"O(length) time, O(1) space", """
def drop_from_end(head, n):
    dummy = ListNode(0, head)
    slow = fast = dummy
    for _ in range(n + 1):
        fast = fast.next
    while fast:
        slow, fast = slow.next, fast.next
    slow.next = slow.next.next
    return dummy.next
""", """
class Solution {
    ListNode dropFromEnd(ListNode head, int n) {
        ListNode dummy = new ListNode(0);
        dummy.next = head;
        ListNode slow = dummy, fast = dummy;
        for (int i = 0; i <= n; i++) fast = fast.next;
        while (fast != null) { slow = slow.next; fast = fast.next; }
        slow.next = slow.next.next;
        return dummy.next;
    }
}
""")
D("lru-cache", 6, "Least-recently-used cache", "Medium", "linked-list", """
Build a cache that holds at most `capacity` keys. `get(key)` returns the value or `-1`. `put(key, value)` adds or updates. When a new key would go over capacity, evict the key that was used longest ago. Both `get` and `put` count as use. Both must be O(1). `capacity` is at least 1.
""", "LRUCache", "capacity:int", ["get(key:int)->int","put(key:int, value:int)->void"],
[[[2],["put",[1,10]],["put",[2,20]],["get",[1]],["put",[3,30]],["get",[2]],["get",[3]]],
 [[1],["put",[1,1]],["put",[1,2]],["get",[1]],["put",[2,3]],["get",[1]]],
 [[3]]+[x for i in range(40) for x in (["put",[i*7%5,i]],["get",[i%5]])]],
[[None,None,10,None,-1,30]],
["You need fast lookup and fast reordering. Does one structure do both?",
 "A map finds the entry. What lets you move an entry to the front in O(1)?",
 "Map from key to node, plus a doubly linked list ordered by use, with dummy nodes at both ends."],
"The map finds the node and the doubly linked list moves it, each in O(1). Python's OrderedDict and Java's LinkedHashMap do this for you, but interviewers usually want the list by hand, so practise that version.",
"O(1) per call, O(capacity) space", """
class Node:
    def __init__(self, key=0, value=0):
        self.key, self.value = key, value
        self.prev = self.next = None

class LRUCache:
    def __init__(self, capacity):
        self.capacity, self.nodes = capacity, {}
        self.old, self.new = Node(), Node()   # dummies at each end
        self.old.next, self.new.prev = self.new, self.old

    def _unlink(self, n):
        n.prev.next, n.next.prev = n.next, n.prev

    def _add_newest(self, n):
        n.prev, n.next = self.new.prev, self.new
        self.new.prev.next = n
        self.new.prev = n

    def get(self, key):
        if key not in self.nodes:
            return -1
        n = self.nodes[key]
        self._unlink(n)
        self._add_newest(n)
        return n.value

    def put(self, key, value):
        if key in self.nodes:
            self._unlink(self.nodes[key])
        self.nodes[key] = n = Node(key, value)
        self._add_newest(n)
        if len(self.nodes) > self.capacity:
            stale = self.old.next
            self._unlink(stale)
            del self.nodes[stale.key]
""", """
class LRUCache {
    private static class Node {
        int key, value; Node prev, next;
        Node(int key, int value) { this.key = key; this.value = value; }
    }
    private final int capacity;
    private final Map<Integer, Node> nodes = new HashMap<>();
    private final Node oldest = new Node(0, 0), newest = new Node(0, 0); // dummies

    LRUCache(int capacity) {
        this.capacity = capacity;
        oldest.next = newest;
        newest.prev = oldest;
    }

    int get(int key) {
        Node n = nodes.get(key);
        if (n == null) return -1;
        unlink(n);
        addNewest(n);
        return n.value;
    }

    void put(int key, int value) {
        Node old = nodes.remove(key);
        if (old != null) unlink(old);
        Node n = new Node(key, value);
        nodes.put(key, n);
        addNewest(n);
        if (nodes.size() > capacity) {
            Node stale = oldest.next;
            unlink(stale);
            nodes.remove(stale.key);
        }
    }

    private void unlink(Node n) { n.prev.next = n.next; n.next.prev = n.prev; }

    private void addNewest(Node n) {
        n.prev = newest.prev;
        n.next = newest;
        newest.prev.next = n;
        newest.prev = n;
    }
}
""")
