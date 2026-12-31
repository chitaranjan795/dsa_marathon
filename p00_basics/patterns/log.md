# Java Pattern Practice Log

## 001: Square Pattern

**File:** `p001_squarePattern.java`
**Topics:** for loops, nested loops, `print` vs `println`
**Goal:** Print a square of `n` rows and `n` columns.
**Learning:**

- The outer loop controls the rows.
- The inner loop controls the columns.
- println() moves to the next line after each row.

## 002: Left Triangle Pattern

**File:** `p002_leftTrianglePattern.java`
**Topics:** Nested loops, loop conditions that depend on the row number
**Goal:** Print a triangle where the number of stars grows with each row.
**Learning:**

- The inner loop limit depends on the outer loop variable (for example, `j <= i`).

## 003: Left Triangle with Right Vacuum Pattern

**File:** `p003_left_Triangle_right_vacuum_pattern.java`
**Topics:** Nested loops, printing spaces and stars
**Goal:** Print a triangle and control the empty space beside it.
**Learning:**

- Empty space is also part of the pattern.
- Work out the number of spaces and stars for each row before coding.

## 004: Triangle Pattern

**File:** `p004_triangle_pattern.java`
**Topics:** Multiple inner loops, spacing, alignment
**Goal:** Print a centered triangle.
**Learning:**

- One inner loop can print the spaces and another the stars.
- For `n` rows with rows counted from 1, a centered triangle uses `n - i` spaces and `2 * i - 1` stars.
