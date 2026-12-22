-- MockDuo Phase 1 Sample Questions & Model Answers
-- 10 Easy + 10 Medium + 10 Hard for each of the 4 domains (120 questions total).
-- Run this script SECOND (after 001_schema.sql) in your Supabase SQL Editor.

WITH seed_data (domain, level, topic, prompt, model_answer, hints) AS (
  VALUES
  -- ==========================================================================
  -- DOMAIN 1: DSA — EASY (10)
  -- ==========================================================================
  (
    'DSA',
    'Easy',
    'Arrays & Hashing',
    'Given an integer array and a target sum, how do you find two distinct indices whose values add up to the target?',
    'Use a hash map storing value -> index as you iterate once through the array. For each element x, compute complement = target - x. If complement already exists in the map, return [map[complement], i]; otherwise store map[x] = i. Time complexity is O(n) and extra space is O(n).',
    ARRAY['Can you avoid checking every pair in O(n^2)?', 'Think about storing previously seen numbers for O(1) lookup.']
  ),
  (
    'DSA',
    'Easy',
    'Strings',
    'How do you check whether a string is a palindrome while ignoring non-alphanumeric characters and letter casing?',
    'Place two pointers at the left and right ends of the string. Advance left while it points to a non-alphanumeric character, and move right backward similarly. Compare lowercased characters at left and right; if they differ return false, otherwise move both inward. Time complexity is O(n) with O(1) extra space.',
    ARRAY['Try two pointers moving inward from both ends.', 'Skip punctuation and spaces on the fly to keep space O(1).']
  ),
  (
    'DSA',
    'Easy',
    'Stacks',
    'How do you validate whether a string containing (), {}, and [] brackets is properly balanced?',
    'Use a stack. Push opening brackets onto the stack. When encountering a closing bracket, check that the stack is non-empty and its top matches the corresponding opening bracket; if not, return false. At the end, return whether the stack is empty. Time O(n), space O(n).',
    ARRAY['The most recently opened bracket must close first.', 'A LIFO stack matches pairs naturally.']
  ),
  (
    'DSA',
    'Easy',
    'Arrays & Greedy',
    'Given daily stock prices, how do you find the maximum profit from buying on one day and selling on a later day?',
    'Track the minimum price seen so far as you scan left to right, and update maxProfit = max(maxProfit, currentPrice - minPrice). Initialize minPrice to Infinity and maxProfit to 0 so a falling market returns 0. Time complexity is O(n) and space is O(1).',
    ARRAY['You must buy before you sell.', 'Maintain the lowest price seen up to today.']
  ),
  (
    'DSA',
    'Easy',
    'Linked Lists',
    'How do you reverse a singly linked list iteratively without allocating new list nodes?',
    'Maintain three pointers: prev = null, curr = head, and nextTemp. On each step, save curr.next in nextTemp, set curr.next = prev, advance prev = curr, and set curr = nextTemp. When curr becomes null, prev is the new head. Time O(n), space O(1).',
    ARRAY['Save the next node before overwriting curr.next.', 'Three pointers (prev, curr, next) suffice.']
  ),
  (
    'DSA',
    'Easy',
    'Binary Search',
    'Explain binary search on a sorted array and mention one common implementation pitfall.',
    'Maintain low = 0 and high = n - 1. While low <= high, compute mid = low + Math.floor((high - low) / 2). If arr[mid] == target return mid; if arr[mid] < target set low = mid + 1; else set high = mid - 1. A common pitfall in typed languages is integer overflow from (low + high) / 2, plus off-by-one errors in loop bounds. Time O(log n), space O(1).',
    ARRAY['Halve the search interval each step.', 'Watch out for overflow in mid and loop termination conditions.']
  ),
  (
    'DSA',
    'Easy',
    'Linked Lists',
    'How do you merge two sorted singly linked lists into one sorted list?',
    'Create a dummy sentinel node and a tail pointer. While both lists are non-empty, attach the smaller head node to tail.next and advance that list and tail. After one list finishes, attach the remainder of the other list directly to tail.next and return dummy.next. Time O(n + m), space O(1).',
    ARRAY['A dummy head simplifies handling the first node.', 'Once one list runs out, link the rest directly.']
  ),
  (
    'DSA',
    'Easy',
    'Trees',
    'How do you find the maximum depth of a binary tree?',
    'Using recursion (DFS), the depth of a null node is 0, and for any non-null node it is 1 + max(depth(left), depth(right)). Alternatively, run BFS level by level with a queue and count the number of levels. Time O(n); space O(h) for recursion stack or O(w) for BFS queue.',
    ARRAY['What is the base case for an empty subtree?', 'Combine the heights of left and right subtrees.']
  ),
  (
    'DSA',
    'Easy',
    'Queues & Stacks',
    'How can you implement a FIFO queue using two LIFO stacks with amortized O(1) operations?',
    'Use an input stack and an output stack. Enqueue pushes onto the input stack in O(1). For dequeue or peek, if the output stack is empty, pop all elements from input and push them onto output, reversing their order, then pop/peek from output. Each element moves at most once from input to output, giving amortized O(1) time per operation.',
    ARRAY['Reversing a stack twice restores FIFO order.', 'Only transfer elements when the output stack is empty.']
  ),
  (
    'DSA',
    'Easy',
    'Bit Manipulation',
    'Every element in an array appears twice except one element that appears once. How do you find it in O(1) extra space?',
    'XOR all elements together. Because a ^ a = 0 and a ^ 0 = a, and XOR is commutative and associative, all paired numbers cancel out to 0, leaving only the unique number. Time complexity is O(n) and extra space is O(1).',
    ARRAY['Recall what happens when you XOR a number with itself.', 'XOR is order-independent.']
  ),

  -- ==========================================================================
  -- DOMAIN 1: DSA — MEDIUM (10)
  -- ==========================================================================
  (
    'DSA',
    'Medium',
    'Sliding Window',
    'How do you find the length of the longest substring without repeating characters?',
    'Use a sliding window [left, right] with a hash map storing each character''s latest seen index. When s[right] is already in the map at index >= left, jump left to lastSeen[s[right]] + 1. Update lastSeen[s[right]] = right and track maxLen = max(maxLen, right - left + 1). Time O(n), space O(min(n, alphabet)).',
    ARRAY['Track the left boundary of a valid window.', 'Make sure left never moves backward.']
  ),
  (
    'DSA',
    'Medium',
    'Two Pointers',
    'How do you find all unique triplets in an array that sum to zero?',
    'Sort the array first in O(n log n). Fix index i from 0 to n - 3, skipping duplicates of nums[i]. Use two pointers left = i + 1 and right = n - 1 to find pairs summing to -nums[i], skipping duplicate values after finding a valid triplet. Total time is O(n^2) and auxiliary space is O(1) excluding output.',
    ARRAY['Sorting makes duplicate skipping and two-pointer scanning easy.', 'Reduce 3Sum to sorted 2Sum for each fixed first element.']
  ),
  (
    'DSA',
    'Medium',
    'Intervals',
    'How do you merge all overlapping intervals in a list of [start, end] pairs?',
    'Sort intervals by their start time in O(n log n). Initialize result with the first interval. For each subsequent interval, if its start <= last.end, update last.end = max(last.end, current.end); otherwise append it as a new interval. Time O(n log n), space O(n) for the output.',
    ARRAY['Sort by start time first.', 'Compare current start with the previous merged interval''s end.']
  ),
  (
    'DSA',
    'Medium',
    'Trees',
    'How do you validate whether a binary tree is a valid Binary Search Tree (BST)?',
    'Checking only immediate children is insufficient because all nodes in a left subtree must be strictly less than every ancestor above them. Pass valid range bounds (min, max) down recursively: root gets (-Infinity, +Infinity), left gets (min, node.val), right gets (node.val, max). Alternatively, perform an in-order traversal and verify strictly increasing values. Time O(n), space O(h).',
    ARRAY['Why is comparing just node.left.val < node.val < node.right.val wrong?', 'Propagate allowed lower and upper bounds down the tree.']
  ),
  (
    'DSA',
    'Medium',
    'Graphs & BFS/DFS',
    'Given a 2D grid of land (1) and water (0), how do you count the number of islands?',
    'Iterate through every cell in the grid. Whenever you encounter an unvisited land cell (''1''), increment the island count and launch DFS or BFS to mark all 4-directionally connected land cells as visited (or mutate to ''0'' if allowed). Each cell is visited at most once, so time is O(R * C) and worst-case space is O(R * C).',
    ARRAY['Each connected component of 1s is one island.', 'Mark visited cells so you do not recount them.']
  ),
  (
    'DSA',
    'Medium',
    'Dynamic Programming',
    'Given coin denominations and a target amount, how do you find the minimum number of coins needed to make that amount?',
    'Use bottom-up 1D DP where dp[a] is the fewest coins to form amount a. Initialize dp[0] = 0 and all others to amount + 1 (infinity). For each a from 1 to amount and each coin <= a, set dp[a] = min(dp[a], dp[a - coin] + 1). Return dp[amount] > amount ? -1 : dp[amount]. Time O(amount * coins), space O(amount).',
    ARRAY['Greedy fails on denominations like [1, 3, 4] for target 6.', 'Build optimal answers for smaller amounts first.']
  ),
  (
    'DSA',
    'Medium',
    'Heaps & Quickselect',
    'How do you find the k-th largest element in an unsorted array without fully sorting it?',
    'Two standard approaches: (1) Maintain a min-heap of size k while iterating through all n elements; whenever heap size exceeds k, pop the minimum. The heap root is the k-th largest in O(n log k) time and O(k) space. (2) Use Quickselect with random pivot partitioning for O(n) average time and O(1) space.',
    ARRAY['A min-heap of size k keeps only the top k candidates.', 'Can partitioning like Quicksort narrow down one side?']
  ),
  (
    'DSA',
    'Medium',
    'Graphs & Topological Sort',
    'Given prerequisites as directed pairs [course, prereq], how do you determine if it is possible to finish all courses?',
    'Model courses as a directed graph where prereq -> course. The schedule is valid iff the graph has no cycle (is a DAG). Use Kahn''s BFS algorithm: compute in-degrees, enqueue all nodes with in-degree 0, repeatedly pop and decrement neighbors'' in-degrees, and count processed nodes. If processed count equals total courses, return true. Time O(V + E), space O(V + E).',
    ARRAY['Think of this as cycle detection in a directed graph.', 'Which courses have zero prerequisites to start with?']
  ),
  (
    'DSA',
    'Medium',
    'Binary Search',
    'How do you search for a target in a rotated sorted array with distinct values in O(log n) time?',
    'At any midpoint mid, at least one half [low..mid] or [mid..high] is guaranteed to be sorted. Check if arr[low] <= arr[mid] to identify which half is sorted. Then check whether target lies within that sorted half''s bounds; if so discard the other half, otherwise search the unsorted half. Time O(log n), space O(1).',
    ARRAY['Splitting a rotated sorted array always leaves one side strictly sorted.', 'Check whether target falls inside the sorted half''s range.']
  ),
  (
    'DSA',
    'Medium',
    'Design & Data Structures',
    'How do you design an LRU (Least Recently Used) Cache supporting O(1) get and put operations?',
    'Combine a hash map (key -> node) with a doubly linked list ordered from most recently used (head) to least recently used (tail). On get, move the node to head in O(1). On put, if key exists update and move to head; otherwise insert at head and if capacity is exceeded remove the tail node and delete its key from the map. Both operations run in O(1) time; space is O(capacity).',
    ARRAY['You need O(1) lookup by key plus O(1) reordering.', 'A hash map plus doubly linked list gives both.']
  ),

  -- ==========================================================================
  -- DOMAIN 1: DSA — HARD (10)
  -- ==========================================================================
  (
    'DSA',
    'Hard',
    'Heaps',
    'How do you merge k sorted linked lists efficiently, and what is the time complexity?',
    'Use a min-heap storing the current head node of each non-empty list (at most k nodes in the heap). Repeatedly extract the smallest node, append it to the result list, and push its next node if present. With N total nodes across k lists, each push/pop takes O(log k), giving O(N log k) time and O(k) heap space. Divide-and-conquer pairwise merging also achieves O(N log k) time.',
    ARRAY['At each step, the next smallest node must be one of the k list heads.', 'Track the k candidates in a min-heap.']
  ),
  (
    'DSA',
    'Hard',
    'Heaps & Data Streams',
    'How do you design a data structure that adds numbers from a stream and returns the running median in O(log n) / O(1)?',
    'Maintain two heaps: a max-heap (low) for the smaller half of numbers and a min-heap (high) for the larger half, keeping their sizes balanced (low.size == high.size or low.size == high.size + 1). On insert, push to low, move low''s top to high to preserve ordering, and rebalance if high exceeds low. Median is low.top (odd) or average of both tops (even). Insert is O(log n), median is O(1).',
    ARRAY['Partition the stream into a smaller half and a larger half.', 'Which heap types give instant access to the middle elements?']
  ),
  (
    'DSA',
    'Hard',
    'Dynamic Programming',
    'How do you compute the Edit Distance (Levenshtein distance) between two strings using insert, delete, and replace?',
    'Let dp[i][j] be minimum operations to convert word1[0..i-1] to word2[0..j-1]. Base cases: dp[i][0] = i and dp[0][j] = j. Transition: if word1[i-1] == word2[j-1], dp[i][j] = dp[i-1][j-1]; else dp[i][j] = 1 + min(dp[i-1][j] (delete), dp[i][j-1] (insert), dp[i-1][j-1] (replace)). Time O(m * n), space O(m * n) or O(min(m, n)) with rolling arrays.',
    ARRAY['Define subproblems over prefixes of both strings.', 'Compare the last characters of the current prefixes.']
  ),
  (
    'DSA',
    'Hard',
    'Monotonic Stack / Two Pointers',
    'Given an elevation map array, how do you compute how much rainwater can be trapped in O(n) time and O(1) space?',
    'Use two pointers left = 0 and right = n - 1, tracking leftMax and rightMax. At each step, move the pointer with the smaller bar inward: if height[left] < height[right], update leftMax = max(leftMax, height[left]) and add leftMax - height[left] to water, then left++; otherwise do the symmetric step on right. Because the opposite side is taller, the smaller max guarantees the water bound. Time O(n), space O(1).',
    ARRAY['Water above bar i depends on min(maxLeft, maxRight) - height[i].', 'If height[left] < height[right], which side limits the water at left?']
  ),
  (
    'DSA',
    'Hard',
    'Sliding Window',
    'Given strings s and t, how do you find the minimum window substring of s containing all characters of t (with multiplicities)?',
    'Build a frequency map of needed characters from t. Expand right pointer over s, decrementing needed counts and incrementing a formed counter when a character hits its exact target count. While formed == requiredUniqueChars, update the best window and shrink left to find a tighter valid window. Time O(|s| + |t|), space O(|s| + |t|).',
    ARRAY['Expand until the window satisfies t, then shrink greedily from the left.', 'Track how many distinct required characters currently meet their target count.']
  ),
  (
    'DSA',
    'Hard',
    'Graphs & Shortest Path',
    'How does Word Ladder find the shortest transformation sequence from beginWord to endWord changing one letter at a time?',
    'Treat words as vertices with edges between words differing by 1 character, and run BFS from beginWord for shortest unweighted path. To generate neighbors quickly, replace each position i (0..L-1) with ''a''..''z'' or pre-index wildcard patterns like "h*t" in a hash map. Bidirectional BFS from beginWord and endWord cuts the search space dramatically. Time O(N * L^2).',
    ARRAY['Unweighted shortest path calls for BFS.', 'Can wildcard buckets like *ot avoid comparing every pair of words?']
  ),
  (
    'DSA',
    'Hard',
    'Binary Search',
    'How do you find the median of two sorted arrays of sizes m and n in O(log(min(m, n))) time?',
    'Binary search a partition index i on the smaller array A; the partition index on B is fixed as j = Math.floor((m + n + 1) / 2) - i so left halves contain half the elements. Valid partition holds when A[i-1] <= B[j] and B[j-1] <= A[i] (using -Infinity/+Infinity at boundaries). Adjust binary search bounds accordingly; median comes from max(A[i-1], B[j-1]) and min(A[i], B[j]). Time O(log(min(m, n))), space O(1).',
    ARRAY['Partition both arrays simultaneously so the left side holds (m+n+1)/2 items.', 'Only check cross-boundary comparisons A[i-1] <= B[j] and B[j-1] <= A[i].']
  ),
  (
    'DSA',
    'Hard',
    'Trees & Serialization',
    'How do you serialize a binary tree into a string and deserialize it back into the exact original structure?',
    'Use preorder DFS (or level-order BFS) recording explicit null markers such as "#". During serialization, append node.val or "#" separated by commas. During deserialization, consume tokens from an index/iterator in the same preorder sequence: if "#", return null; otherwise create node, recursively build node.left, then recursively build node.right. Time O(n), space O(n).',
    ARRAY['One traversal without null markers is ambiguous.', 'Preorder plus explicit null tokens uniquely determines the tree.']
  ),
  (
    'DSA',
    'Hard',
    'Graphs & Topological Sort',
    'Given a sorted dictionary of words in an unknown alien language, how do you derive a valid character ordering?',
    'Compare each adjacent pair of words (w1, w2). Find the first index k where w1[k] != w2[k]; add directed edge w1[k] -> w2[k] and stop comparing that pair. Check the edge case where w1 is longer than w2 and w2 is a prefix of w1 (invalid ordering -> return ""). Finally run Kahn''s topological sort over all unique characters; if a cycle exists, return "". Time O(total characters).',
    ARRAY['Only the first differing character between adjacent words gives an ordering constraint.', 'Remember the invalid prefix edge case ("abc" before "ab").']
  ),
  (
    'DSA',
    'Hard',
    'Dynamic Programming & Graphs',
    'How do you find the length of the longest strictly increasing path in an integer matrix?',
    'Use DFS with memoization (top-down DP). From any cell (r, c), explore its 4 neighbors whose value is strictly greater than matrix[r][c]. Because paths are strictly increasing, cycles are impossible, so no visited set is needed—only cache memo[r][c] = 1 + max(dfs(nr, nc)). Compute for all cells and return the maximum. Each cell and edge is evaluated once: time O(R * C), space O(R * C).',
    ARRAY['Strictly increasing values guarantee the dependency graph is a DAG.', 'Cache the longest path starting from each cell.']
  ),

  -- ==========================================================================
  -- DOMAIN 2: WEB DEVELOPMENT — EASY (10)
  -- ==========================================================================
  (
    'Web Development',
    'Easy',
    'HTTP & REST',
    'What is the difference between HTTP GET and POST requests, and which one is idempotent?',
    'GET retrieves a resource without changing server state, sends parameters in the URL query string, can be cached/bookmarked, and is both safe and idempotent. POST submits data in the request body to create a resource or trigger state changes, is not cached by default, and is NOT idempotent (repeating POST can create duplicate records).',
    ARRAY['Think about server state changes and browser caching.', 'What happens if you submit the same request twice?']
  ),
  (
    'Web Development',
    'Easy',
    'HTML & Accessibility',
    'Why should developers use semantic HTML elements like <header>, <nav>, <main>, and <button> instead of generic <div> tags?',
    'Semantic HTML conveys meaning to browsers, screen readers, and search engines. Native <button> elements automatically provide keyboard focus, Enter/Space activation, and ARIA roles without custom JavaScript. Proper landmarks (<main>, <nav>) let assistive technology users jump directly to content and improve maintainability and SEO.',
    ARRAY['Consider keyboard navigation and screen readers.', 'Compare <div onClick> with a native <button>.']
  ),
  (
    'Web Development',
    'Easy',
    'CSS Layout',
    'When would you choose CSS Flexbox versus CSS Grid for a layout?',
    'Flexbox is designed for one-dimensional layouts—aligning items along a single row or column (e.g., navbars, button groups, card rows). CSS Grid is designed for two-dimensional layouts where rows and columns are controlled simultaneously (e.g., page shells, dashboards, responsive multi-column grids). They complement each other well inside the same page.',
    ARRAY['One-dimensional axis vs two-dimensional rows and columns.', 'Think of a navbar vs a full dashboard layout.']
  ),
  (
    'Web Development',
    'Easy',
    'JavaScript Fundamentals',
    'Explain the difference between == and === in JavaScript, and compare let, const, and var.',
    '=== checks strict equality without type coercion (values and types must match), whereas == performs implicit type coercion before comparing (e.g., "5" == 5 is true). var is function-scoped and hoisted with undefined; let and const are block-scoped and remain in the Temporal Dead Zone until declaration. const prevents reassigning the binding, though objects/arrays held by const remain mutable.',
    ARRAY['Mention type coercion for ==.', 'Compare scoping and hoisting between var, let, and const.']
  ),
  (
    'Web Development',
    'Easy',
    'React Basics',
    'In React, what is the difference between props and state?',
    'Props (properties) are read-only inputs passed from a parent component down to a child component to configure its appearance or behavior. State is internal, mutable data owned and managed by a component itself (via hooks like useState); updating state triggers a re-render of that component and its children.',
    ARRAY['Who owns and updates the data?', 'Can a child component directly mutate its props?']
  ),
  (
    'Web Development',
    'Easy',
    'React Lists',
    'Why does React require a unique key prop on list items, and why is using the array index often discouraged?',
    'React uses keys to match elements between renders during reconciliation so it knows which items were added, removed, or reordered. If items are inserted, deleted, or sorted, array indices shift and React can pair the wrong DOM nodes or component state with items. Stable unique IDs (like database IDs) avoid subtle state bugs.',
    ARRAY['Think about what happens when you insert an item at the top of a list with inputs.', 'Keys help React track item identity across renders.']
  ),
  (
    'Web Development',
    'Easy',
    'Browser Storage',
    'Compare cookies, localStorage, and sessionStorage in the browser.',
    'localStorage persists across browser restarts per origin (~5-10 MB) and is accessible via JS. sessionStorage has the same API but clears when the tab closes. Cookies are smaller (~4 KB), can carry expiration dates, are sent automatically with matching HTTP requests, and can be marked HttpOnly (unreadable by JS), Secure, and SameSite for authentication.',
    ARRAY['Compare lifetime, capacity, and whether data is sent automatically to the server.', 'Which one supports HttpOnly?']
  ),
  (
    'Web Development',
    'Easy',
    'Async JavaScript',
    'Explain Promises and async/await in JavaScript, and how you handle errors cleanly.',
    'A Promise represents the eventual completion (fulfilled) or failure (rejected) of an asynchronous operation. async/await is syntactic sugar over Promises that lets asynchronous code read sequentially. Errors in async functions are caught with try/catch blocks around awaited calls (or .catch() on Promises), and Promise.all() runs independent operations concurrently.',
    ARRAY['async/await is built on top of Promises.', 'How do you avoid running independent fetches sequentially when they can run in parallel?']
  ),
  (
    'Web Development',
    'Easy',
    'HTTP Status Codes',
    'What do HTTP status codes 200, 201, 400, 401, 403, 404, and 500 indicate?',
    '200 OK means a request succeeded; 201 Created means a new resource was created. 400 Bad Request indicates invalid client input; 401 Unauthorized means missing or invalid authentication; 403 Forbidden means authenticated but lacking permission; 404 Not Found means the resource does not exist; 500 Internal Server Error signals an unexpected server failure.',
    ARRAY['Separate 4xx client errors from 5xx server errors.', 'Distinguish 401 (who are you?) from 403 (you are not allowed).']
  ),
  (
    'Web Development',
    'Easy',
    'DOM & Events',
    'What is event bubbling and event delegation in the DOM?',
    'Event bubbling means an event triggered on a nested element propagates upward through its ancestor elements unless stopped with stopPropagation(). Event delegation leverages bubbling by attaching a single listener on a parent container instead of many listeners on child elements, checking event.target (or closest()) to handle dynamically added children with minimal memory.',
    ARRAY['Events travel from the target up to document.', 'Why attach one listener to a <ul> instead of 100 listeners to <li> elements?']
  ),

  -- ==========================================================================
  -- DOMAIN 2: WEB DEVELOPMENT — MEDIUM (10)
  -- ==========================================================================
  (
    'Web Development',
    'Medium',
    'Browser Security',
    'What is CORS (Cross-Origin Resource Sharing), why do browsers enforce it, and what triggers a preflight request?',
    'CORS is a browser security mechanism built on the Same-Origin Policy that controls whether frontend JS on one origin (scheme + host + port) can read responses from another origin. A browser sends an OPTIONS preflight request before "non-simple" requests (e.g., custom headers like Authorization, PUT/DELETE methods, or application/json bodies) to verify server-returned Access-Control-Allow-* headers.',
    ARRAY['Remember that CORS is enforced by browsers, not curl/servers.', 'Custom headers or JSON Content-Type trigger an OPTIONS check.']
  ),
  (
    'Web Development',
    'Medium',
    'JavaScript Runtime',
    'Explain the JavaScript Event Loop, distinguishing between the call stack, microtask queue, and macrotask queue.',
    'JavaScript executes synchronous code on a single call stack. When asynchronous callbacks finish, timers (setTimeout), DOM events, and I/O enter the macrotask (task) queue, while Promise .then/.catch/await continuations and queueMicrotask enter the microtask queue. After the call stack clears, the event loop drains ALL queued microtasks before running the next macrotask and repainting.',
    ARRAY['Microtasks run before the next setTimeout callback.', 'The event loop empties the entire microtask queue after each task.']
  ),
  (
    'Web Development',
    'Medium',
    'Next.js & Rendering',
    'Compare CSR, SSR, SSG, and React Server Components (RSC) in Next.js.',
    'CSR renders UI in the browser after JS loads. SSR generates HTML on the server per request, improving SEO and first paint. SSG pre-renders HTML at build time for static content. React Server Components execute strictly on the server (zero client JS bundle cost for server-only code/queries) and stream rendered UI, while Client Components hydrate only where interactivity or browser APIs are required.',
    ARRAY['Compare where HTML is built and how much JS ships to the browser.', 'Server Components never ship their code to the client bundle.']
  ),
  (
    'Web Development',
    'Medium',
    'Web Security',
    'Explain XSS and CSRF attacks and list concrete defenses against each.',
    'XSS (Cross-Site Scripting) injects malicious scripts into pages viewed by users; prevent it via context-aware output escaping (React''s JSX default), avoiding unsafe innerHTML, strict Content Security Policy (CSP), and HttpOnly cookies. CSRF (Cross-Site Request Forgery) tricks a logged-in user''s browser into sending authenticated requests; prevent it with SameSite=Lax/Strict cookies, anti-CSRF tokens, and verifying Origin/Referer headers.',
    ARRAY['XSS runs attacker JS in the victim''s browser; CSRF abuses automatic cookie sending.', 'Mention HttpOnly/CSP for XSS and SameSite/CSRF tokens for CSRF.']
  ),
  (
    'Web Development',
    'Medium',
    'React Performance',
    'What is the difference between debouncing and throttling, and when do you use each in UI code?',
    'Debouncing waits until an event stops firing for X milliseconds before running the handler (e.g., search-as-you-type API requests or form auto-save). Throttling executes the handler at most once every X milliseconds during continuous events (e.g., scroll tracking, window resize calculations, or live mic meter sampling).',
    ARRAY['Search input wait vs continuous scroll updates.', 'One waits for quiet; the other caps execution frequency.']
  ),
  (
    'Web Development',
    'Medium',
    'Authentication',
    'Compare JWT-based stateless auth in Authorization headers vs HttpOnly session cookies.',
    'Storing JWTs in localStorage leaves them exposed if an XSS vulnerability exists, though they easily support cross-domain APIs. HttpOnly, Secure, SameSite cookies cannot be read by JavaScript (protecting tokens from XSS theft) and work naturally with SSR frameworks like Next.js, while requiring CSRF awareness and server/cookie-size limits. Session revocability also requires server state or short-lived tokens + refresh rotation.',
    ARRAY['Never put sensitive auth tokens in localStorage if avoidable.', 'Think about XSS exposure vs immediate session revocation.']
  ),
  (
    'Web Development',
    'Medium',
    'React Hooks',
    'How does useEffect work in React, what are common mistakes with dependency arrays, and how do you avoid race conditions on fetches?',
    'useEffect synchronizes a component with external systems after commit. Common pitfalls include omitting dependencies (causing stale closures), creating object/function dependencies inline (triggering infinite loops), and missing cleanup functions. For async fetches, pass an AbortController signal (or ignore flag) in the cleanup function so stale responses from earlier renders cannot overwrite newer state.',
    ARRAY['What happens if a slow older request resolves after a fast newer request?', 'Use AbortController in the cleanup function.']
  ),
  (
    'Web Development',
    'Medium',
    'Database & APIs',
    'Compare offset-based pagination versus cursor-based pagination for an API endpoint.',
    'Offset pagination (LIMIT/OFFSET) is simple and allows jumping to arbitrary pages, but becomes slow on deep pages (DB scans and discards skipped rows) and duplicates/skips items when rows are inserted or deleted concurrently. Cursor pagination seeks using an indexed column (e.g., WHERE created_at < cursor LIMIT N), giving consistent O(log n) index performance and no skipped items on live feeds.',
    ARRAY['What happens if a new post is inserted while the user clicks Page 2?', 'Why does OFFSET 100000 get slow in SQL?']
  ),
  (
    'Web Development',
    'Medium',
    'Performance',
    'How does HTTP caching work with Cache-Control and ETag headers?',
    'Cache-Control (e.g., public, max-age=3600 or no-store) tells browsers and CDNs whether and how long a response can be reused without contacting the origin. An ETag is a content hash/version validator: when cached data goes stale, the client sends If-None-Match with the ETag; if unchanged, the server replies 304 Not Modified with an empty body, saving bandwidth.',
    ARRAY['Separate freshness (max-age) from revalidation (ETag / 304).', 'What should private user data use in Cache-Control?']
  ),
  (
    'Web Development',
    'Medium',
    'Databases & Indexing',
    'What is a database index, how does a B-tree index speed up queries, and what is the tradeoff of adding too many indexes?',
    'A B-tree index maintains a sorted balanced tree structure mapping column values to row pointers, reducing lookups and range queries from O(N) full table scans to O(log N) tree traversals. However, every index consumes extra disk/memory and slows down INSERT, UPDATE, and DELETE operations because Postgres must update all affected indexes on writes.',
    ARRAY['Reads get faster, writes pay a cost.', 'Mention sorted balanced tree lookups vs full table scans.']
  ),

  -- ==========================================================================
  -- DOMAIN 2: WEB DEVELOPMENT — HARD (10)
  -- ==========================================================================
  (
    'Web Development',
    'Hard',
    'Core Web Vitals',
    'Explain LCP, INP, and CLS, and name concrete techniques to optimize each in a production Next.js app.',
    'LCP (Largest Contentful Paint) measures loading speed of the main visible element; improve via SSR/streaming, priority/preloaded hero images, font-display: swap, and minimal render-blocking CSS. INP (Interaction to Next Paint) measures responsiveness; improve by breaking up long JS tasks, reducing client bundle hydration, and deferring non-urgent state updates. CLS (Cumulative Layout Shift) measures visual stability; reserve explicit width/height/aspect-ratio on media and avoid inserting banners above existing content.',
    ARRAY['INP replaced FID to measure overall interaction responsiveness.', 'Think loading, interactivity, and layout stability.']
  ),
  (
    'Web Development',
    'Hard',
    'Real-time Systems',
    'Compare Long Polling, Server-Sent Events (SSE), WebSockets, and WebRTC for real-time features.',
    'Long Polling holds HTTP requests open until data arrives—simple fallback but higher overhead. SSE uses a single HTTP connection for unidirectional server-to-client text streams with auto-reconnect. WebSockets provide full-duplex bidirectional messaging (ideal for chat, collaborative editors, presence). WebRTC uses UDP/ICE/SRTP peer-to-peer or SFU media routing for sub-second audio/video where TCP head-of-line blocking would lag.',
    ARRAY['Directionality and protocol (HTTP vs TCP vs UDP/WebRTC) matter.', 'Why is WebRTC preferred over WebSockets for live video/audio?']
  ),
  (
    'Web Development',
    'Hard',
    'PostgreSQL & Security',
    'How does PostgreSQL Row Level Security (RLS) work, and what are key best practices to prevent data leaks?',
    'RLS enforces row-filtering predicates inside Postgres itself for every SELECT/INSERT/UPDATE/DELETE query using session context like auth.uid(). Best practices: enable RLS on all public tables, enforce WITH CHECK on writes in addition to USING on reads, never expose service_role keys to clients, index columns used in policies (e.g., user_id), and separate sensitive columns into restricted tables when column-level secrecy is required.',
    ARRAY['RLS checks rows, not individual columns unless split or revoked.', 'Keep USING and WITH CHECK distinct for reads vs writes.']
  ),
  (
    'Web Development',
    'Hard',
    'API Reliability',
    'How do you design an API endpoint to be idempotent and safe against duplicate submissions or network retries?',
    'Require clients to generate and send a unique Idempotency-Key header (e.g., UUID) per logical action. The server stores the key alongside a request payload hash and cached response in an atomic transaction or unique-constrained table. Retries with the same key return the stored outcome without executing side effects twice; mismatched payloads return 409/422.',
    ARRAY['Think of payment or booking requests retried after a timeout.', 'Use a client-generated unique key stored atomically on the server.']
  ),
  (
    'Web Development',
    'Hard',
    'Distributed Systems & Traffic',
    'Compare Token Bucket, Leaky Bucket, and Sliding Window rate limiting algorithms, and explain where you store counters.',
    'Token Bucket allows controlled bursts up to bucket capacity while refilling at a steady rate. Leaky Bucket smooths traffic out at a constant rate. Sliding Window Log/Counter avoids boundary burst spikes seen in Fixed Windows. In multi-instance deployments, store counters centrally in Redis using atomic Lua scripts or INCR + EXPIRE so instances share one consistent limit.',
    ARRAY['In-memory maps break across multiple server instances.', 'Token bucket supports short bursts cleanly.']
  ),
  (
    'Web Development',
    'Hard',
    'React & Next.js Internals',
    'Explain React Hydration, what causes hydration mismatch errors, and how Streaming SSR with Suspense improves TTFB.',
    'Hydration attaches event listeners and reconciles React state onto server-rendered HTML without recreating DOM nodes. Mismatches occur when initial client render output differs from server HTML (e.g., Date.now(), Math.random(), reading window/localStorage during first render, or browser extensions). Streaming SSR sends the static shell immediately and streams <Suspense> boundaries as slow data finishes, cutting Time to First Byte and Time to Interactive.',
    ARRAY['Client first render must match server HTML byte-for-byte.', 'Suspense lets fast parts render before slow database queries resolve.']
  ),
  (
    'Web Development',
    'Hard',
    'Collaborative Editing',
    'How do CRDTs (such as Yjs) enable real-time collaborative editing without a central lock, and how do they differ from OT?',
    'CRDTs (Conflict-free Replicated Data Types) assign unique, causally ordered identifiers to every edit so concurrent updates from multiple clients commute and merge deterministically into the exact same document state regardless of arrival order, even after offline edits. Operational Transformation (OT) transforms indices against concurrent operations, usually requiring a central server to establish a single canonical order.',
    ARRAY['CRDTs converge deterministically without central operation ordering.', 'Think of concurrent offline edits syncing back online.']
  ),
  (
    'Web Development',
    'Hard',
    'Microservices & BFF',
    'How do you prevent N+1 query problems in both SQL ORMs and GraphQL/API layers?',
    'In SQL/ORMs, replace per-row lazy queries inside loops with SQL JOINs, WHERE id IN (...), or explicit eager loading. In GraphQL or service aggregators, use DataLoader to batch all individual record lookups requested within a single event-loop tick into one batched query and cache results per request.',
    ARRAY['1 query for N parents + N queries for children = N+1.', 'Batching within a single tick + eager SQL joins solve it.']
  ),
  (
    'Web Development',
    'Hard',
    'Observability & Reliability',
    'What is a Circuit Breaker pattern in web backends, and how does it work alongside retries with exponential backoff and jitter?',
    'Retries with exponential backoff and randomized jitter prevent thundering-herd overload on transient errors. If a downstream dependency fails persistently, a Circuit Breaker trips to OPEN after crossing an error threshold and fails fast without hammering the struggling service. After a cooldown timeout it enters HALF-OPEN to test a few probe requests and closes again if healthy.',
    ARRAY['Retrying a dead service nonstop makes outages worse.', 'Explain Closed, Open, and Half-Open states plus jitter.']
  ),
  (
    'Web Development',
    'Hard',
    'Browser Rendering Pipeline',
    'Trace the browser critical rendering path from receiving HTML bytes to pixels on screen, and explain why transform/opacity animations are faster than top/left.',
    'The browser parses HTML into DOM and CSS into CSSOM, combines them into the Render Tree, computes Layout (geometry), Paints pixels into layers, and Composites layers onto the GPU. Animating layout properties like top/left/width triggers costly Layout + Paint on every frame. Animating GPU-composited properties like transform and opacity skips Layout and Paint, running smoothly on the compositor thread at 60+ fps.',
    ARRAY['DOM + CSSOM -> Render Tree -> Layout -> Paint -> Composite.', 'Avoid triggering Layout/Reflow during animations.']
  ),

  -- ==========================================================================
  -- DOMAIN 3: AI/ML — EASY (10)
  -- ==========================================================================
  (
    'AI/ML',
    'Easy',
    'ML Paradigms',
    'Explain the difference between supervised learning, unsupervised learning, and reinforcement learning with one example each.',
    'Supervised learning learns a mapping from labeled input-output pairs (e.g., classifying emails as spam/not-spam or predicting house prices). Unsupervised learning discovers hidden structure in unlabeled data (e.g., customer segmentation via K-Means clustering or PCA). Reinforcement learning trains an agent to take sequential actions in an environment to maximize cumulative reward (e.g., game playing or robotics control).',
    ARRAY['Focus on whether labels or reward signals exist.', 'Give a concrete example for each of the three.']
  ),
  (
    'AI/ML',
    'Easy',
    'Generalization',
    'What are overfitting and underfitting, and how do you diagnose and fix them?',
    'Underfitting happens when a model is too simple to capture the underlying pattern, yielding high training and high validation error; fix by adding features, increasing model capacity, or reducing regularization. Overfitting happens when a model memorizes training noise, giving very low training error but high validation error; fix with more training data, regularization (L1/L2, dropout), early stopping, or simpler models.',
    ARRAY['Compare training error vs validation error.', 'Memorizing noise vs missing the signal.']
  ),
  (
    'AI/ML',
    'Easy',
    'Data Splitting',
    'Why do we split data into train, validation, and test sets instead of evaluating on training data?',
    'Training error measures memorization, not generalization to unseen data. The training set fits model parameters, the validation set tunes hyperparameters and selects architectures without leaking the final exam, and the held-out test set is evaluated once at the end to obtain an unbiased estimate of real-world performance.',
    ARRAY['Tuning hyperparameters on the test set causes leakage.', 'Keep one untouched set for final unbiased evaluation.']
  ),
  (
    'AI/ML',
    'Easy',
    'Evaluation Metrics',
    'Why can accuracy be misleading on imbalanced datasets, and what are precision, recall, and F1-score?',
    'If 99% of transactions are legitimate, predicting "legitimate" always gives 99% accuracy while catching zero fraud. Precision = TP / (TP + FP) measures how often positive predictions are right. Recall = TP / (TP + FN) measures how many actual positives were caught. F1-score is their harmonic mean, 2 * P * R / (P + R), penalizing extreme imbalance between precision and recall.',
    ARRAY['Consider 99:1 class imbalance.', 'Distinguish false positives from false negatives.']
  ),
  (
    'AI/ML',
    'Easy',
    'Linear Models',
    'Compare Linear Regression and Logistic Regression: what does each predict and how does Logistic Regression output probabilities?',
    'Linear Regression predicts continuous numeric values via y = w^T x + b using MSE loss. Despite its name, Logistic Regression is a binary classifier: it passes the linear score z = w^T x + b through the sigmoid function 1 / (1 + e^-z) to squash outputs into (0, 1) probabilities, trained by minimizing binary cross-entropy (log loss).',
    ARRAY['Logistic Regression is for classification, not regression.', 'Mention the sigmoid function and log loss.']
  ),
  (
    'AI/ML',
    'Easy',
    'Optimization',
    'Explain Gradient Descent and compare Batch, Mini-batch, and Stochastic Gradient Descent (SGD).',
    'Gradient Descent iteratively updates parameters theta = theta - lr * grad(loss) in the opposite direction of the loss gradient. Batch GD uses the entire dataset per step (accurate gradient, slow/high memory). SGD uses 1 sample per step (fast, noisy updates that help escape shallow minima). Mini-batch GD uses small batches (e.g., 32-256), balancing GPU vectorization speed with stable convergence.',
    ARRAY['Think about batch size = N vs 1 vs B.', 'Why does mini-batch work best on modern GPUs?']
  ),
  (
    'AI/ML',
    'Easy',
    'Preprocessing',
    'Why is feature scaling (standardization or normalization) important for algorithms like KNN, SVM, or linear models with GD, and when is it unnecessary?',
    'Distance-based models (KNN, K-Means, RBF SVM) and gradient-based optimizers are dominated by features with larger numeric ranges (e.g., salary in lakhs vs age 18-60), skewing distances or creating elongated loss contours that slow convergence. Tree-based models (Decision Trees, Random Forests, XGBoost) split along single feature thresholds monotonically, so feature scaling does not change their splits.',
    ARRAY['Compare Euclidean distance and gradient contours vs decision tree thresholds.', 'Fit the scaler only on training data to avoid leakage.']
  ),
  (
    'AI/ML',
    'Easy',
    'Neural Networks',
    'Why do neural networks need non-linear activation functions like ReLU, and how does ReLU differ from Sigmoid?',
    'Without non-linear activations, stacking linear layers W2(W1 x) collapses into a single linear transformation capable of learning only linear boundaries. ReLU(x) = max(0, x) is fast to compute, non-saturating for positive inputs (reducing vanishing gradients), and encourages sparse activations, whereas Sigmoid squashes large inputs to flat regions where gradients approach zero.',
    ARRAY['A composition of linear functions is still linear.', 'Compare Sigmoid saturation at extremes vs ReLU''s derivative for x > 0.']
  ),
  (
    'AI/ML',
    'Easy',
    'Clustering',
    'How does the K-Means clustering algorithm work, and what are two of its limitations?',
    'K-Means initializes K centroids, assigns every point to its nearest centroid (Euclidean distance), recomputes each centroid as the mean of its assigned points, and repeats until assignments stabilize. Limitations: you must choose K upfront, it is sensitive to random initialization (mitigated by K-Means++), assumes spherical equally sized clusters, and is sensitive to outliers.',
    ARRAY['Alternates assignment step and centroid update step.', 'Think about choosing K and non-spherical clusters.']
  ),
  (
    'AI/ML',
    'Easy',
    'Bias-Variance Tradeoff',
    'What is the bias-variance tradeoff in machine learning?',
    'Bias is error from overly simplistic model assumptions (causing underfitting). Variance is sensitivity to small fluctuations in the training set (causing overfitting). Increasing model complexity typically lowers bias while raising variance; the goal is finding the sweet spot that minimizes total expected generalization error (Bias^2 + Variance + irreducible noise).',
    ARRAY['High bias = misses the pattern; high variance = fits noise.', 'Think of model complexity moving bias and variance in opposite directions.']
  ),

  -- ==========================================================================
  -- DOMAIN 3: AI/ML — MEDIUM (10)
  -- ==========================================================================
  (
    'AI/ML',
    'Medium',
    'Regularization',
    'Compare L1 (Lasso) and L2 (Ridge) regularization mathematically and explain why L1 produces sparse weights.',
    'L2 adds lambda * sum(w_i^2) to the loss, shrinking all weights smoothly toward zero and helping handle collinearity. L1 adds lambda * sum(|w_i|), whose constant subgradient pushes small weights all the way to exact zero—performing automatic feature selection. Geometrically, the L1 diamond constraint corners lie on coordinate axes where error contours tend to intersect.',
    ARRAY['Compare penalty shape: diamond (L1) vs circle (L2).', 'Look at the derivative of |w| vs w^2 near zero.']
  ),
  (
    'AI/ML',
    'Medium',
    'Ensemble Learning',
    'Compare Bagging (e.g., Random Forest) and Boosting (e.g., XGBoost / Gradient Boosting).',
    'Bagging trains many deep, independent trees in parallel on bootstrap samples (Random Forest also samples feature subsets per split) and averages them, primarily reducing variance. Boosting trains shallow trees sequentially, where each tree fits the residual errors/gradients of the combined previous ensemble, primarily reducing bias—requiring careful learning rate and depth tuning to avoid overfitting.',
    ARRAY['Parallel variance reduction vs sequential bias reduction.', 'Mention bootstrap sampling and feature subsampling.']
  ),
  (
    'AI/ML',
    'Medium',
    'Validation',
    'Explain k-fold cross-validation and when you should use Stratified k-fold or Group k-fold instead.',
    'k-fold splits training data into k equal folds, training on k-1 folds and validating on the remaining fold k times, then averaging metrics for a more reliable estimate. Stratified k-fold preserves class proportions across folds (essential for imbalanced classification). Group k-fold keeps all rows sharing a group ID (e.g., same patient or user) in the same fold to prevent data leakage.',
    ARRAY['What if one user has 10 rows split across train and validation?', 'Stratified preserves class ratios; Group prevents entity leakage.']
  ),
  (
    'AI/ML',
    'Medium',
    'Deep Learning Training',
    'Explain Dropout and Batch Normalization, and how their behavior changes between training and inference.',
    'Dropout randomly zeroes a fraction p of activations during training to prevent neuron co-adaptation; at inference, all neurons stay active and outputs/weights are scaled appropriately (inverted dropout scales by 1/(1-p) during training). Batch Normalization normalizes layer activations using mini-batch mean/variance during training (smoothing optimization), while at inference it uses fixed running averages accumulated during training.',
    ARRAY['Never forget model.eval() in PyTorch!', 'Training uses batch statistics/random masks; inference must be deterministic.']
  ),
  (
    'AI/ML',
    'Medium',
    'Classification Curves',
    'What are ROC-AUC and PR-AUC, and when should you prefer PR-AUC?',
    'ROC plots True Positive Rate (Recall) against False Positive Rate across classification thresholds; ROC-AUC measures ranking quality regardless of threshold. However, when the positive class is very rare (e.g., 0.5% positives), FPR stays tiny even with many false positives, making ROC look overly optimistic. PR-AUC (Precision vs Recall) ignores true negatives and highlights false positive errors much more clearly on imbalanced data.',
    ARRAY['False Positive Rate uses True Negatives in its denominator.', 'Which curve focuses strictly on positive class predictions?']
  ),
  (
    'AI/ML',
    'Medium',
    'Dimensionality Reduction',
    'How does Principal Component Analysis (PCA) work, and what preprocessing step is mandatory before running it?',
    'PCA finds orthogonal unit directions (principal components) that capture maximum variance in the data by computing eigenvectors of the covariance matrix (or via SVD on the centered data matrix) and projecting points onto the top k eigenvectors. Centering (and usually standardizing features to unit variance) is mandatory beforehand; otherwise high-magnitude features dominate the variance directions.',
    ARRAY['PCA maximizes projected variance using orthogonal axes.', 'Must center/standardize features first.']
  ),
  (
    'AI/ML',
    'Medium',
    'NLP & Embeddings',
    'Compare TF-IDF representations with dense word/sentence embeddings and explain cosine similarity.',
    'TF-IDF builds high-dimensional sparse vectors weighting words by frequency in a document vs rarity across the corpus, capturing exact keyword overlap but missing synonyms ("car" vs "automobile"). Dense embeddings map words or sentences via neural networks into low-dimensional vectors where semantic similarity aligns with geometric proximity. Cosine similarity measures the angle cos(theta) = (A . B) / (||A|| ||B||), ignoring vector length differences.',
    ARRAY['Exact lexical match vs semantic proximity.', 'Cosine similarity depends on direction, not magnitude.']
  ),
  (
    'AI/ML',
    'Medium',
    'CNNs',
    'Explain convolution, stride, padding, and pooling in Convolutional Neural Networks (CNNs).',
    'A convolution slides small learnable kernels across spatial positions, exploiting local connectivity and weight sharing to detect translation-invariant patterns like edges and textures. Stride sets step size (downsampling spatial size); padding adds border zeros (often "same" padding) to preserve spatial dimensions and edge information. Pooling (max or average) summarizes local neighborhoods, shrinking feature maps and computation.',
    ARRAY['Why do CNNs have far fewer parameters than MLPs on images?', 'Explain local receptive fields and weight sharing.']
  ),
  (
    'AI/ML',
    'Medium',
    'LLM Application Engineering',
    'What is Retrieval-Augmented Generation (RAG), and what are its main failure modes?',
    'RAG augments an LLM prompt at query time with relevant chunks retrieved from an external knowledge base (often via vector + keyword hybrid search), reducing hallucinations and enabling fresh private data without retraining weights. Common failure modes include poor chunking that breaks context, weak retrieval recall/ranking (missing the true passage), and the generator ignoring retrieved context or failing when chunks contradict.',
    ARRAY['Separate the Retrieval step from the Generation step.', 'Think chunking, embedding mismatch, and context adherence.']
  ),
  (
    'AI/ML',
    'Medium',
    'Deep Learning Optimization',
    'Why does Adam often converge faster than plain SGD, and what is vanishing gradient?',
    'Adam maintains per-parameter adaptive learning rates by tracking both an exponentially decaying average of past gradients (momentum, first moment) and squared gradients (adaptive scaling, second moment). Vanishing gradients occur in deep networks when repeated chain-rule multiplication of small derivatives (< 1, e.g., sigmoid/tanh) shrinks gradients near early layers to ~0; mitigated by ReLU, residual skip connections, normalization, and proper weight initialization (He/Xavier).',
    ARRAY['Adam combines momentum with RMSProp-style per-weight scaling.', 'Skip connections give gradients a direct highway backward.']
  ),

  -- ==========================================================================
  -- DOMAIN 3: AI/ML — HARD (10)
  -- ==========================================================================
  (
    'AI/ML',
    'Hard',
    'Transformers',
    'Walk through Scaled Dot-Product Self-Attention, explaining Q, K, V matrices and why we divide by sqrt(d_k).',
    'Each token embedding is linearly projected into Query (Q), Key (K), and Value (V) vectors. Attention weights are computed as softmax((Q K^T) / sqrt(d_k)) and multiplied by V to produce context-aware representations. Dividing by sqrt(d_k) is critical because for large d_k, dot products grow in variance proportional to d_k, pushing softmax into flat saturation regions with tiny gradients. Multi-head attention runs this in parallel across subspace projections.',
    ARRAY['Why does large d_k hurt softmax gradients without scaling?', 'Explain variance of the dot product of two d_k-dimensional vectors.']
  ),
  (
    'AI/ML',
    'Hard',
    'Transformers & Positional Info',
    'Why do Transformers need positional encodings, and compare sinusoidal/learned positional embeddings with RoPE (Rotary Position Embedding).',
    'Pure self-attention is permutation-equivariant—without position info, "dog bites man" looks identical to "man bites dog". Absolute sinusoidal or learned embeddings add position vectors at input layer 0. RoPE rotates Q and K vectors by angles proportional to token position inside each attention layer so Q_m . K_n depends naturally on relative offset (m - n), improving length generalization.',
    ARRAY['Self-attention has no recurrence or convolution order bias.', 'Absolute input addition vs relative rotation inside Q/K.']
  ),
  (
    'AI/ML',
    'Hard',
    'LLM Inference & Efficiency',
    'Explain how the KV cache works during autoregressive LLM decoding, and how GQA/MQA reduces its memory footprint.',
    'During autoregressive generation, computing attention for token t requires Keys and Values of all previous tokens 1..t-1. Caching past K and V tensors avoids recomputing them on every step, reducing generation from O(T^2) work per sequence to O(T) incremental work per token—at the cost of huge GPU VRAM growth with batch size and context length. Multi-Query (MQA) shares one K/V head across all Q heads; Grouped-Query Attention (GQA) shares K/V heads across groups of Q heads to shrink cache memory cleanly.',
    ARRAY['Decode is memory-bandwidth bound because of the KV cache.', 'Sharing K/V heads across multiple Query heads shrinks VRAM.']
  ),
  (
    'AI/ML',
    'Hard',
    'Parameter-Efficient Fine-Tuning',
    'How does LoRA (Low-Rank Adaptation) fine-tune large models cheaply without modifying all base weights?',
    'LoRA freezes the pretrained weight matrix W (d x k) and injects a trainable low-rank bypass deltaW = B * A, where A is (r x k) and B is (d x r) with rank r << min(d, k). B is initialized to 0 and A randomly so deltaW = 0 at start. Only A and B update during backprop, slashing optimizer state VRAM, and at inference B*A can be merged directly into W with zero latency overhead.',
    ARRAY['Freeze W and approximate weight updates as a product of two skinny matrices.', 'Why can LoRA add zero inference latency?']
  ),
  (
    'AI/ML',
    'Hard',
    'LLM Alignment',
    'Compare SFT, RLHF (PPO), and DPO (Direct Preference Optimization) for aligning LLMs.',
    'Supervised Fine-Tuning (SFT) teaches format and instruction following on curated prompt-response pairs. RLHF trains a separate Reward Model on human preference rankings and optimizes the policy with PPO plus a KL-divergence penalty to avoid reward hacking/drift—powerful but complex and unstable across 4 models in memory. DPO eliminates the explicit reward model and RL loop by deriving a closed-form classification-like loss directly on chosen vs rejected pairs.',
    ARRAY['PPO needs policy, reference, reward, and value models.', 'DPO optimizes preferences directly with a closed-form objective.']
  ),
  (
    'AI/ML',
    'Hard',
    'Generative Models',
    'How do Diffusion Models generate images, and what is Classifier-Free Guidance (CFG)?',
    'Diffusion models define a forward Markov process that gradually adds Gaussian noise to clean data over T steps until it resembles pure noise, and train a neural network (U-Net or DiT) to predict the added noise (or velocity) at timestep t for iterative denoising during sampling. Classifier-Free Guidance trains both conditional and unconditional noise predictions (via random label dropout) and extrapolates eps_guided = eps_uncond + w * (eps_cond - eps_uncond) to boost prompt adherence vs diversity.',
    ARRAY['Forward noising + learned reverse denoising.', 'CFG interpolates/extrapolates between conditional and unconditional predictions.']
  ),
  (
    'AI/ML',
    'Hard',
    'Production ML Systems',
    'Explain data drift, concept drift, and training-serving skew in deployed ML models, and how to monitor them.',
    'Data (covariate) drift is a shift in input distribution P(X) (e.g., new user demographics). Concept drift is a change in P(Y|X) where the relationship between features and target evolves (e.g., fraud patterns). Training-serving skew occurs when feature computation differs between offline training and online inference pipelines. Monitor input distribution stats (PSI/KL divergence), prediction distributions, delayed ground-truth metrics, and log raw online features for consistent training replay.',
    ARRAY['Separate P(X) changes, P(Y|X) changes, and pipeline bugs.', 'Use a shared feature store or transformation code to prevent skew.']
  ),
  (
    'AI/ML',
    'Hard',
    'Evaluation & Retrieval',
    'How do you evaluate a RAG pipeline systematically across retrieval and generation stages?',
    'Evaluate retrieval and generation independently on a curated golden dataset. For retrieval, measure Recall@k, MRR (Mean Reciprocal Rank), and NDCG@k against ground-truth relevant chunks. For generation, assess Faithfulness/Groundedness (are claims supported strictly by retrieved chunks, no hallucination?), Answer Relevance (does it address the user question?), and Context Precision using LLM-as-a-judge or human review.',
    ARRAY['If retrieval fails, generation cannot succeed—measure both separately.', 'Mention Recall@k / MRR and Faithfulness / Groundedness.']
  ),
  (
    'AI/ML',
    'Hard',
    'Hardware & Training Scale',
    'Compare Data Parallelism (DDP), Tensor Parallelism, Pipeline Parallelism, and ZeRO/FSDP for multi-GPU training.',
    'DDP replicates the full model on each GPU, splits batches, and All-Reduces gradients—fails when one model exceeds single-GPU memory. FSDP / ZeRO shards optimizer states, gradients, and parameters across GPUs and gathers weights just-in-time per layer. Tensor Parallelism splits individual weight matrices (like attention/MLP projections) across fast NVLink GPUs within a node. Pipeline Parallelism places consecutive layer blocks on different GPUs using micro-batching to limit idle pipeline bubbles.',
    ARRAY['Think about whether the bottleneck is batch throughput or model size exceeding 1 GPU VRAM.', 'Mention sharding optimizer states (ZeRO) vs splitting layers/matrices.']
  ),
  (
    'AI/ML',
    'Hard',
    'Model Calibration',
    'What does it mean for a classifier to be well-calibrated, and how do Temperature Scaling and Expected Calibration Error (ECE) work?',
    'A model is calibrated when predicted probabilities match true empirical frequencies (among predictions with 0.8 confidence, ~80% are actually positive). Modern deep networks are often overconfident. ECE bins predictions by confidence and averages |accuracy - confidence| per bin. Temperature Scaling is a simple post-hoc fix for classification: divide logits by a single scalar T > 0 tuned on validation NLL before softmax—preserving top-1 accuracy while smoothing probabilities.',
    ARRAY['Accuracy can be high while predicted probabilities are overconfident.', 'Temperature scaling divides logits by T without changing argmax ranking.']
  ),

  -- ==========================================================================
  -- DOMAIN 4: HR — EASY (10)
  -- ==========================================================================
  (
    'HR',
    'Easy',
    'Introduction',
    'Tell me about yourself and what sparked your interest in software or technology.',
    'Structure the response in 60-90 seconds using Present -> Past -> Future: (1) Present: your degree, year/graduation status, and core technical strengths; (2) Past: 1-2 relevant projects, internships, or hackathons with measurable impact; (3) Future: why this specific role/company excites you and what you hope to contribute. Keep it concise and tailored to the job rather than reciting your entire resume.',
    ARRAY['Keep it under 90 seconds using Present-Past-Future.', 'Tie one concrete project to the role you want.']
  ),
  (
    'HR',
    'Easy',
    'Motivation',
    'Why do you want to join our company, and why this specific role?',
    'Show genuine research in three parts: (1) something specific about the company''s product, engineering challenges, or mission; (2) how the day-to-day responsibilities of the role align with skills you have built in projects or internships; (3) how you want to grow and contribute over your first year. Avoid generic answers like "good work culture" without specific context.',
    ARRAY['Connect company specifics + your relevant skills + mutual growth.', 'Avoid vague flattery; mention a product or problem they work on.']
  ),
  (
    'HR',
    'Easy',
    'Self-Awareness',
    'What are your biggest strengths, and can you share an example demonstrating one?',
    'Pick 1-2 strengths genuinely relevant to the role (e.g., structured debugging, fast learning, clear communication) and immediately back each up with a short real example showing action and outcome. Concrete proof ("I traced a race condition in our college fest registration API that cut failed signups to zero") is far stronger than listing buzzwords.',
    ARRAY['Pair every claimed strength with a real example.', 'Choose strengths that matter for an entry-level teammate.']
  ),
  (
    'HR',
    'Easy',
    'Growth Mindset',
    'What is a weakness or area you are currently working to improve?',
    'Choose a real, non-disqualifying skill gap (not a disguised strength like "I work too hard"), explain how you noticed it, and focus primarily on concrete steps you are taking to improve it plus measurable progress so far. For instance: spending too long polishing UI details before shipping core features, and fixing it by writing timeboxed checklists first.',
    ARRAY['Avoid cliche fake weaknesses.', 'Spend 70% of your answer on the concrete steps you take to improve.']
  ),
  (
    'HR',
    'Easy',
    'Project Ownership',
    'Tell me about a project you are most proud of. What was your exact role?',
    'Briefly explain the problem the project solved, clearly state your individual contributions (especially if it was a team project), highlight one technical or design tradeoff you made, and share a tangible result (users, speed improvement, grade, or demo outcome). Interviewers want to understand what *you* personally built and learned.',
    ARRAY['Use "I" for your own contributions, not just "we".', 'Mention why you built it, one hurdle, and the result.']
  ),
  (
    'HR',
    'Easy',
    'Learning Agility',
    'Describe a time you had to learn a completely new tool or technology under a tight deadline.',
    'Use STAR (Situation, Task, Action, Result): explain what you needed to build, how you broke down learning efficiently (official docs, small minimal prototype, asking targeted questions), how you shipped on time, and what habit you kept from that experience.',
    ARRAY['Show a structured learning strategy rather than panic.', 'Highlight how fast you went from zero to working output.']
  ),
  (
    'HR',
    'Easy',
    'Teamwork',
    'Do you prefer working independently or in a team, and why?',
    'Show adaptability: explain that you enjoy collaborating during design reviews, brainstorming, and unblocking peers because diverse perspectives catch blind spots early, while also thriving during focused independent execution once tasks and interfaces are clearly defined. Give a quick example showing both.',
    ARRAY['Avoid extreme "only solo" or "need constant hand-holding" answers.', 'Show you balance collaboration with independent ownership.']
  ),
  (
    'HR',
    'Easy',
    'Career Goals',
    'Where do you see yourself professionally in the next two to three years?',
    'Express a realistic, growth-oriented path: mastering the fundamentals in your first year, taking end-to-end ownership of features/systems by year two, mentoring new interns or juniors, and contributing meaningfully to product reliability or architecture. Align your ambition with growing inside the team.',
    ARRAY['Focus on skill depth, ownership, and impact rather than job titles.', 'Connect your goals to growing with the team.']
  ),
  (
    'HR',
    'Easy',
    'Time Management',
    'How do you prioritize tasks when multiple exams, project deadlines, or assignments clash?',
    'Describe a repeatable system: list all deliverables with hard deadlines and impact, break large tasks into small milestones, tackle high-impact/blocking items first, communicate early if a deadline is at risk, and avoid silent last-minute crunch. Support it with a real semester or hackathon example.',
    ARRAY['Mention urgency vs impact and proactive communication.', 'Give a brief real example from college or internships.']
  ),
  (
    'HR',
    'Easy',
    'Candidate Questions',
    'At the end of an interview, what thoughtful questions should you ask the interviewer?',
    'Prepare 2-3 genuine questions that show curiosity and ownership, such as: "What does success look like for a fresher in the first 90 days?", "What is the biggest technical or product challenge your team is tackling this quarter?", or "How does code review and mentorship work on the team?" Avoid asking things easily found on the homepage.',
    ARRAY['Ask about 90-day expectations, team challenges, or mentorship.', 'Never say "No, I have no questions" unless every detail was truly answered.']
  ),

  -- ==========================================================================
  -- DOMAIN 4: HR — MEDIUM (10)
  -- ==========================================================================
  (
    'HR',
    'Medium',
    'Conflict Resolution',
    'Tell me about a time you disagreed with a teammate or senior on a technical or project decision. How did you handle it?',
    'Use STAR with empathy and objectivity: explain the differing views calmly, show that you listened to understand their constraints (deadline, maintainability, scope), brought data or a small prototype rather than ego, agreed on a shared criterion or compromise, and supported the final decision constructively.',
    ARRAY['Focus on shared goals and objective data, not winning an argument.', 'Show respect for the teammate even if your idea wasn''t picked.']
  ),
  (
    'HR',
    'Medium',
    'Accountability',
    'Describe a mistake or bug you caused that affected others, and what you did after discovering it.',
    'Own the mistake cleanly without blaming others or circumstances. Walk through: (1) spotting and immediately communicating the issue to affected people; (2) fixing the root cause; and (3) putting a safeguard in place (tests, checklist, validation) so the same mistake could not recur.',
    ARRAY['Take full ownership with zero finger-pointing.', 'Include the systemic fix you added afterward.']
  ),
  (
    'HR',
    'Medium',
    'Receiving Feedback',
    'Tell me about a piece of tough or critical feedback you received and how you responded to it.',
    'Share a specific situation (e.g., code review comment, mentor feedback, or presentation critique), acknowledge your initial reaction honestly without defensiveness, explain how you asked clarifying questions to act on it, and demonstrate how applying that feedback improved your later work.',
    ARRAY['Demonstrate coachability and zero defensiveness.', 'Show the concrete change in your behavior afterward.']
  ),
  (
    'HR',
    'Medium',
    'Failure & Resilience',
    'Tell me about a time a project, competition, or goal failed or fell short of expectations. What did you learn?',
    'Be candid about what went wrong (unrealistic scope, skipped testing, unclear team division), avoid blaming teammates, highlight what you salvaged or delivered anyway, and emphasize the specific operational lesson you applied on your very next project.',
    ARRAY['Interviewers look for honest reflection, not perfection.', 'Highlight what you changed on the next project.']
  ),
  (
    'HR',
    'Medium',
    'Ownership Under Ambiguity',
    'Describe a situation where project requirements were vague or kept changing. How did you move forward?',
    'Explain how you reduced ambiguity proactively: wrote down assumptions, asked concise clarifying questions to stakeholders, built an incremental MVP slice for early feedback instead of guessing the whole system silently, and kept interfaces modular so changes stayed cheap.',
    ARRAY['Show proactive clarification and small feedback loops.', 'Don''t wait passively when specs are unclear.']
  ),
  (
    'HR',
    'Medium',
    'Initiative',
    'Give an example of when you went above and beyond what was expected without being asked.',
    'Describe a real friction point you noticed (e.g., slow manual setup, missing documentation, flaky script, or poor onboarding for new club/team members), why you decided to fix it, how you balanced it against your core responsibilities, and the measurable time or effort it saved others.',
    ARRAY['Highlight spotting an unowned problem and fixing it sustainably.', 'Show impact on teammates or users, not extra hours alone.']
  ),
  (
    'HR',
    'Medium',
    'Communication',
    'Tell me about a time you had to explain a complex technical concept to a non-technical stakeholder.',
    'Show audience awareness: replace jargon with plain analogies tied to what the listener cares about (user experience, cost, deadline risk), verify understanding with quick check-ins, and summarize clear options with tradeoffs so the stakeholder could make an informed decision.',
    ARRAY['Translate technical jargon into business or user impact.', 'Focus on clarity rather than sounding clever.']
  ),
  (
    'HR',
    'Medium',
    'Pressure & Deadlines',
    'Describe a high-pressure situation where something broke close to a deadline. How did you stay calm and resolve it?',
    'Walk through how you triaged systematically: stopped guessing randomly, reproduced the issue, isolated variables (logs, recent commits), communicated realistic status updates to teammates/leads, deployed a clean minimal fix or rollback, and verified core user flows before declaring done.',
    ARRAY['Demonstrate calm triage rather than frantic trial-and-error.', 'Mention communication during the incident.']
  ),
  (
    'HR',
    'Medium',
    'Team Dynamics',
    'Tell me about a time a teammate was falling behind or struggling on a group project. How did you handle it?',
    'Show empathy and leadership without taking over condescendingly: checked in privately to understand whether the blocker was technical, unclear scope, or personal bandwidth, paired briefly to unblock them or re-balanced sub-tasks transparently with the team, and met the final milestone together.',
    ARRAY['Lead with empathy and private check-in first.', 'Avoid complaining or silently rewriting all their code without telling them.']
  ),
  (
    'HR',
    'Medium',
    'Motivation & Fit',
    'What kind of work environment or team culture brings out your best performance?',
    'Describe constructive traits backed by preference examples: clear ownership with supportive code reviews, psychological safety to ask thoughtful questions early, direct feedback loops, and collaborative teammates who care about quality and users. Keep it authentic and flexible rather than overly rigid.',
    ARRAY['Highlight feedback, ownership, and collaboration.', 'Stay positive and adaptable.']
  ),

  -- ==========================================================================
  -- DOMAIN 4: HR — HARD (10)
  -- ==========================================================================
  (
    'HR',
    'Hard',
    'Ethics & Integrity',
    'If a teammate suggests shipping a feature with a known bug or skipping consent/security checks to hit a launch deadline, what do you do?',
    'Explain clearly that you never compromise user safety, privacy, or integrity silently. You would quantify the exact risk (who is affected, severity), propose fast pragmatic alternatives (feature flag, temporary scoped workaround, fixing the blocker while deferring non-critical polish), and escalate transparently to the manager/lead if needed so leadership makes an informed risk decision rather than hiding it.',
    ARRAY['Balance urgency with non-negotiable security/safety boundaries.', 'Propose practical mitigation options while escalating transparently.']
  ),
  (
    'HR',
    'Hard',
    'Competing Offers & Commitment',
    'You are interviewing with multiple companies right now. How will you decide which offer to accept, and why us?',
    'Be honest and professional without sounding transactional: state that you are exploring roles where you can learn strong engineering practices, solve meaningful problems, and grow with a supportive mentorship culture. Highlight the specific aspects of this company and team that stand out, and commit to communicating timelines transparently with recruiters.',
    ARRAY['Be honest without playing games.', 'Center your decision criteria on learning, impact, and team fit.']
  ),
  (
    'HR',
    'Hard',
    'Scope & Tradeoffs',
    'Tell me about a time you had to push back on a manager, professor, or stakeholder because a request was unrealistic.',
    'Show respectful pushback grounded in evidence: instead of flatly saying "impossible", break down the work estimate, show what breaks (quality, existing commitments, other features), and present clear options—for example, shipping Phase 1 core scope by Friday and Phase 2 next week, or dropping lower-priority scope to hit the date.',
    ARRAY['Bring data and tradeoffs ("Option A vs Option B"), not just "no".', 'Let the stakeholder choose between scope, timeline, or resources.']
  ),
  (
    'HR',
    'Hard',
    'Ambiguous Leadership',
    'Describe a time you took leadership in a situation where nobody had formal authority, and people disagreed on direction.',
    'Walk through how you earned trust without a title: facilitated a brief alignment discussion, summarized everyone''s constraints on one shared doc, proposed an objective tie-breaker (e.g., user impact or time-to-verify), assigned clear owners, and tracked progress visibly so everyone felt heard and aligned.',
    ARRAY['Leadership without authority relies on clarity, listening, and alignment.', 'Show how you got conflicting people moving in one direction.']
  ),
  (
    'HR',
    'Hard',
    'Deep Self-Reflection',
    'What is a strongly held technical or work belief you changed your mind about in the last year, and why?',
    'Pick a genuine mindset shift—for example, moving from "writing clever compact code is best" to "clear readable code with tests saves hours for teammates", or realizing early user feedback beats months of building in isolation. Explain the specific event that challenged your old belief and how your workflow changed permanently.',
    ARRAY['Shows intellectual humility and real maturity.', 'Explain what triggered the change and what you do differently now.']
  ),
  (
    'HR',
    'Hard',
    'Difficult Conversations',
    'Tell me about a time you had to deliver unwelcome news or constructive criticism to a peer.',
    'Describe preparing calmly beforehand, speaking privately and respectfully, focusing strictly on observable behavior/work impact rather than personal traits ("the PR lacked tests and broke staging" vs attacking the person), listening to their perspective, and agreeing on concrete next steps together.',
    ARRAY['Private, specific, behavior-focused, and empathetic.', 'Invite their perspective and agree on next steps.']
  ),
  (
    'HR',
    'Hard',
    'User Empathy & Product Sense',
    'Tell me about a time you disagreed with a user-facing product decision and advocated for the user experience.',
    'Explain how you identified user friction (support feedback, usability testing, accessibility gap, or confusing edge case), quantified how many users or flows were affected, proposed a lightweight improvement that didn''t derail engineering schedules, and tracked whether the change improved completion or reduced errors.',
    ARRAY['Connect engineering work directly to end-user pain.', 'Back advocacy with evidence and low-cost solutions.']
  ),
  (
    'HR',
    'Hard',
    'Career Pivots & Gaps',
    'If an interviewer asks about a low semester grade, project gap, or switching domains into tech, how do you address it effectively?',
    'Address it concisely in 2-3 sentences without over-apologizing or making excuses: give brief honest context, immediately pivot to what changed afterward (improved habits, subsequent grades, projects, certifications, or open-source work), and demonstrate your current readiness through concrete recent proof.',
    ARRAY['Own it briefly, show upward trajectory, and pivot to current proof.', 'Never sound defensive or blame external factors endlessly.']
  ),
  (
    'HR',
    'Hard',
    'Cross-Team Alignment',
    'Describe a time you had to coordinate across multiple people or sub-teams with conflicting priorities to ship one goal.',
    'Explain how you mapped dependencies early, found each party''s incentive (what mattered to frontend, backend, or design), established a shared interface contract or milestone schedule, resolved bottlenecks proactively before integration day, and celebrated shared delivery.',
    ARRAY['Focus on interface contracts, shared visibility, and early integration.', 'Understand what each group optimizes for.']
  ),
  (
    'HR',
    'Hard',
    'Long-Term Ownership',
    'Imagine you join and discover legacy code with no tests that everyone is afraid to touch, yet your first task modifies it. How do you proceed?',
    'Start by reading existing callers and production behavior carefully, avoid rewriting everything blindly on day one, write characterization/integration tests locking in current behavior before changing anything, make small isolated edits, ask an experienced teammate to review edge cases, and leave the module slightly cleaner than you found it.',
    ARRAY['Resist the urge to rewrite blindly.', 'Write characterization tests first to make safe incremental changes.']
  )
),
inserted_questions AS (
  INSERT INTO public.questions (domain, level, topic, prompt)
  SELECT domain, level, topic, prompt
  FROM seed_data
  ON CONFLICT (domain, level, prompt) DO UPDATE
    SET topic = EXCLUDED.topic
  RETURNING id, domain, level, prompt
)
INSERT INTO public.question_secrets (question_id, model_answer, hints)
SELECT iq.id, sd.model_answer, sd.hints
FROM inserted_questions iq
JOIN seed_data sd
  ON sd.domain = iq.domain
 AND sd.level = iq.level
 AND sd.prompt = iq.prompt
ON CONFLICT (question_id) DO UPDATE
  SET model_answer = EXCLUDED.model_answer,
      hints = EXCLUDED.hints;

-- Verification summary (should show 10 per level for all 4 domains = 120 total)
SELECT domain, level, COUNT(*) AS question_count
FROM public.questions
GROUP BY domain, level
ORDER BY domain, CASE level WHEN 'Easy' THEN 1 WHEN 'Medium' THEN 2 ELSE 3 END;
