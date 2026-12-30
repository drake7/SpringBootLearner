"""Problems kept for mock interviews, so each mock is something you haven't seen."""
import random
from ._p import P
R = random.Random(23)
def ints(n, a, b): return [R.randint(a, b) for _ in range(n)]
P("login-streak", 1, "Longest login streak", "Medium", "hashing", """
You get the day numbers when a user logged in, in no particular order and possibly repeated. Return the length of the longest run of days in a row with a login on each. Try to beat sorting.
""", "longestStreak(days:int[])->int",
[[[10,4,20,1,3,2]],[[5,5]],[[]],[[9,1,4,7,3,-1,0,5,8,-1,6]],[ints(1200,0,3000)]], [4,1],
["Sorting works in O(n log n). What would let you skip it?",
 "With a set you can ask \"was there a login on day d + 1?\" in O(1). Where should you start counting?",
 "Only count from days where d - 1 is missing. From there, step forward while the next day is in the set."],
"Starting only at the first day of a run means each day is stepped over once, so the inner loop adds up to O(n). Without that check, a long run would be recounted from every day in it.",
"O(n) time, O(n) space", """
def longest_streak(days):
    seen, best = set(days), 0
    for d in seen:
        if d - 1 in seen:
            continue                # not the start of a run
        end = d
        while end + 1 in seen:
            end += 1
        best = max(best, end - d + 1)
    return best
""", """
class Solution {
    int longestStreak(int[] days) {
        Set<Integer> seen = new HashSet<>();
        for (int d : days) seen.add(d);
        int best = 0;
        for (int d : seen) {
            if (seen.contains(d - 1)) continue;   // not the start of a run
            int end = d;
            while (seen.contains(end + 1)) end++;
            best = Math.max(best, end - d + 1);
        }
        return best;
    }
}
""")
P("few-kinds", 3, "Longest run with few kinds", "Medium", "sliding-window", """
A conveyor carries items, each with a type number. Return the length of the longest stretch that contains at most `k` different types. `k` is at least 1.
""", "longestFewKinds(items:int[], k:int)->int",
[[[1,2,1,3,3,1],2],[[4,4,4],1],[[],2],[[1,2,3,4],2],[[1,2,3],5],[ints(1200,0,9),4]], [4,3],
["Which rule makes a window valid here?",
 "You need to know when a type has fully left the window. A set can't tell you that.",
 "Keep a map of type to count. After adding on the right, shrink from the left while the map has more than k keys, removing a key when its count hits 0."],
"Counts, not a set, because several copies of a type can be inside at once. Each item enters and leaves at most once, so it's linear.",
"O(n) time, O(k) space", """
def longest_few_kinds(items, k):
    count, left, best = {}, 0, 0
    for right, x in enumerate(items):
        count[x] = count.get(x, 0) + 1
        while len(count) > k:
            y = items[left]
            count[y] -= 1
            if count[y] == 0:
                del count[y]
            left += 1
        best = max(best, right - left + 1)
    return best
""", """
class Solution {
    int longestFewKinds(int[] items, int k) {
        Map<Integer, Integer> count = new HashMap<>();
        int left = 0, best = 0;
        for (int right = 0; right < items.length; right++) {
            count.merge(items[right], 1, Integer::sum);
            while (count.size() > k) {
                int y = items[left++];
                if (count.merge(y, -1, Integer::sum) == 0) count.remove(y);
            }
            best = Math.max(best, right - left + 1);
        }
        return best;
    }
}
""")
P("missing-ticket", 5, "Kth missing ticket", "Medium", "binary-search", """
Ticket numbers start at 1. You get the tickets that were handed in, sorted ascending with no repeats. Return the `k`th ticket number that is missing. Tickets go on forever, so the answer can be past the last one. Aim for O(log n).
""", "kthMissing(tickets:int[], k:int)->int",
[[[2,3,6,9],3],[[1,2,3],2],[[],4],[[5],4],[[5],5],[sorted(R.sample(range(1,5000),1500)),900]], [5,5],
["At position i, how many tickets are missing before tickets[i]?",
 "If nothing were missing, tickets[i] would be i + 1. So the number missing is tickets[i] - (i + 1), and it never goes down.",
 "Binary search for the first position where at least k are missing. If that position is p, the answer is p + k."],
"The missing count only rises, so it's a no, no, yes, yes question on positions. With p tickets handed in before the answer, the kth missing number is k plus those p.",
"O(log n) time, O(1) space", """
def kth_missing(tickets, k):
    lo, hi = 0, len(tickets)
    while lo < hi:
        mid = (lo + hi) // 2
        if tickets[mid] - (mid + 1) >= k:
            hi = mid
        else:
            lo = mid + 1
    return lo + k
""", """
class Solution {
    int kthMissing(int[] tickets, int k) {
        int lo = 0, hi = tickets.length;
        while (lo < hi) {
            int mid = lo + (hi - lo) / 2;
            if (tickets[mid] - (mid + 1) >= k) hi = mid;
            else lo = mid + 1;
        }
        return lo + k;
    }
}
""")
P("longest-message-path", 7, "Longest message path", "Medium", "trees", """
In an org chart (a binary tree), a message passes between two people along the links joining them. Return the largest number of links between any two people. The path doesn't have to go through the top.
""", "longestPath(root:Tree)->int",
[[[1,2,3,4,5]],[[1]],[[]],[[1,2,None,3,4,5,None,None,6]],[[1,2]]], [3,0],
["Pick one node as the highest point of the path. What's the longest path that bends there?",
 "It's the depth of its left side plus the depth of its right side.",
 "Write the depth function from day 43. At each node, also update a best value with left + right."],
"The function returns one thing (depth) while keeping track of another (the best bend). Separating what you return from what you record solves many harder tree questions.",
"O(n) time, O(height) stack", """
def longest_path(root):
    best = 0
    def depth(node):
        nonlocal best
        if not node:
            return 0
        left, right = depth(node.left), depth(node.right)
        best = max(best, left + right)
        return 1 + max(left, right)
    depth(root)
    return best
""", """
class Solution {
    private int best = 0;

    int longestPath(TreeNode root) {
        depth(root);
        return best;
    }

    private int depth(TreeNode node) {
        if (node == null) return 0;
        int left = depth(node.left), right = depth(node.right);
        best = Math.max(best, left + right);
        return 1 + Math.max(left, right);
    }
}
""")
P("merge-many-logs", 8, "Merge many sorted logs", "Medium", "heaps-intervals", """
You have several logs. Each is a list of timestamps sorted ascending, and some may be empty. Return one sorted list of every timestamp.
""", "mergeAll(logs:int[][])->int[]",
[[[[1,5,9],[2,5],[3]]],[[[],[4]]],[[]],[[[7]]],[[sorted(ints(60,0,999)) for _ in range(12)]]], [[1,2,3,5,5,9],[4]],
["In week 2 you merged two logs by comparing two front values. What changes with many logs?",
 "You need the smallest of many front values, again and again. What gives you that quickly?",
 "Keep a min-heap of (value, which log, position). Pop the smallest, output it, and push the next value from the same log."],
"The heap only ever holds one entry per log, so each step costs O(log k) for k logs. Collecting everything and sorting is O(n log n) and ignores that the logs are already sorted.",
"O(n log k) time, O(k) extra space", """
import heapq

def merge_all(logs):
    heap = [(log[0], i, 0) for i, log in enumerate(logs) if log]
    heapq.heapify(heap)
    out = []
    while heap:
        value, i, j = heapq.heappop(heap)
        out.append(value)
        if j + 1 < len(logs[i]):
            heapq.heappush(heap, (logs[i][j + 1], i, j + 1))
    return out
""", """
class Solution {
    int[] mergeAll(int[][] logs) {
        // each entry: {value, which log, position}
        PriorityQueue<int[]> heap = new PriorityQueue<>((a, b) -> Integer.compare(a[0], b[0]));
        int total = 0;
        for (int i = 0; i < logs.length; i++) {
            total += logs[i].length;
            if (logs[i].length > 0) heap.add(new int[]{logs[i][0], i, 0});
        }
        int[] out = new int[total];
        for (int k = 0; k < total; k++) {
            int[] top = heap.poll();
            out[k] = top[0];
            int i = top[1], j = top[2] + 1;
            if (j < logs[i].length) heap.add(new int[]{logs[i][j], i, j});
        }
        return out;
    }
}
""")
P("code-morph", 9, "Morph one code into another", "Medium", "graphs", """
Change `start` into `goal` one letter at a time. Every step must be a code in `allowed`, including `goal` itself. All codes have the same length and use lowercase letters. Return the fewest steps, or `-1` if it can't be done.
""", "fewestSteps(start:str, goal:str, allowed:str[])->int",
[["cold","warm",["cord","card","ward","warm","word"]],["aa","bb",["ab"]],["a","a",["a"]],["hit","cog",["hot","dot","dog","lot","log","cog"]],["ab","ba",["bb","ba","aa"]]], [4,-1],
["What are the nodes and the edges?",
 "Codes are nodes, and one-letter changes are edges. Which search gives the fewest steps?",
 "BFS from start. For each code, try all 26 letters in each position and keep those that are allowed and unseen."],
"It never mentions a graph, which is the point: spotting one is the skill. Trying 26 letters per position beats comparing with every allowed code when the list is long.",
"O(n · L · 26) steps for n codes of length L", """
from collections import deque

def fewest_steps(start, goal, allowed):
    left = set(allowed)
    left.discard(start)
    q, steps = deque([start]), 0
    while q:
        for _ in range(len(q)):
            code = q.popleft()
            if code == goal:
                return steps
            for i in range(len(code)):
                for c in "abcdefghijklmnopqrstuvwxyz":
                    nxt = code[:i] + c + code[i + 1:]
                    if nxt in left:
                        left.remove(nxt)      # seen
                        q.append(nxt)
        steps += 1
    return -1
""", """
class Solution {
    int fewestSteps(String start, String goal, String[] allowed) {
        Set<String> left = new HashSet<>(Arrays.asList(allowed));
        left.remove(start);
        Deque<String> q = new ArrayDeque<>();
        q.add(start);
        for (int steps = 0; !q.isEmpty(); steps++) {
            for (int n = q.size(); n > 0; n--) {
                String code = q.poll();
                if (code.equals(goal)) return steps;
                char[] cs = code.toCharArray();
                for (int i = 0; i < cs.length; i++) {
                    char keep = cs[i];
                    for (char c = 'a'; c <= 'z'; c++) {
                        cs[i] = c;
                        String next = new String(cs);
                        if (left.remove(next)) q.add(next);   // remove marks it seen
                    }
                    cs[i] = keep;
                }
            }
        }
        return -1;
    }
}
""")
P("read-the-code", 11, "Ways to read a code", "Medium", "dp-1d", """
Letters are sent as numbers: `a` is 1 up to `z` is 26, with no gaps between them. Return how many ways a string of digits can be read back as letters. For example `12` can be `ab` or `l`. A `0` only makes sense inside 10 or 20. If there's no valid reading, return 0. The string has at least one digit.
""", "countReadings(digits:str)->int",
[["226"],["06"],["10"],["2101"],["27"],["1111111111111111111111111111111111"],["100"]], [3,0],
["Look at the end of the string. What could the last letter have used?",
 "Either one digit or two. Each choice leaves a shorter string.",
 "ways[i] = ways[i-1] if digit i isn't 0, plus ways[i-2] if the last two digits are 10 to 26. ways[0] = 1."],
"It's the stair-climbing idea with rules on each step. Zeros are where most people slip, so test 10, 06 and 100 before you say you're done.",
"O(n) time, O(1) space", """
def count_readings(digits):
    two_back, one_back = 0, 1
    for i, d in enumerate(digits):
        here = one_back if d != "0" else 0
        if i and 10 <= int(digits[i - 1:i + 1]) <= 26:
            here += two_back
        two_back, one_back = one_back, here
    return one_back
""", """
class Solution {
    int countReadings(String digits) {
        int twoBack = 0, oneBack = 1;
        for (int i = 0; i < digits.length(); i++) {
            int here = digits.charAt(i) != '0' ? oneBack : 0;
            if (i > 0) {
                int pair = Integer.parseInt(digits.substring(i - 1, i + 1));
                if (pair >= 10 && pair <= 26) here += twoBack;
            }
            twoBack = oneBack;
            oneBack = here;
        }
        return oneBack;
    }
}
""")
P("hidden-mirror", 12, "Longest hidden mirror", "Medium", "dp-2d", """
Remove any characters you like from `s`, keeping the rest in order. Return the length of the longest result that reads the same both ways.
""", "longestMirror(s:str)->int",
[["bbabcbcab"],["abc"],[""],["a"],["agbdba"],["".join(R.choice("abcd") for _ in range(160))]], [7,1],
["Look at the first and last characters. What if they match? What if they don't?",
 "This is close to a problem you solved this week. What could the second string be?",
 "Either fill a table over (start, end), or find the longest shared sequence of s and s reversed."],
"Seeing that it's the shared-history problem with the string reversed takes a minute and saves twenty. In interviews, say the link out loud: \"this reduces to one I know\".",
"O(n²) time, O(n) space with one row", """
def longest_mirror(s):
    t = s[::-1]
    row = [0] * (len(s) + 1)
    for a in s:
        diagonal = 0
        for j, b in enumerate(t, 1):
            above = row[j]
            row[j] = diagonal + 1 if a == b else max(above, row[j - 1])
            diagonal = above
    return row[-1]
""", """
class Solution {
    int longestMirror(String s) {
        String t = new StringBuilder(s).reverse().toString();
        int n = s.length();
        int[] row = new int[n + 1];
        for (int i = 0; i < n; i++) {
            int diagonal = 0;
            for (int j = 1; j <= n; j++) {
                int above = row[j];
                row[j] = s.charAt(i) == t.charAt(j - 1) ? diagonal + 1 : Math.max(above, row[j - 1]);
                diagonal = above;
            }
        }
        return row[n];
    }
}
""")
IDS = {"login-streak","few-kinds","missing-ticket","longest-message-path","merge-many-logs","code-morph","read-the-code","hidden-mirror"}
