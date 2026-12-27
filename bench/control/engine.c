// The control: blood/engine/src/sales.blood written again in C, line for line, so that a benchmark
// can tell what Blood adds from what any compiled language would. The site does not use it.
// Like most C, it checks neither array bounds nor overflow.
#include <stdint.h>
#define API(name) __attribute__((export_name(name)))
#define IN(type, x) type *x, uint32_t x##_len
typedef uint8_t u8;
typedef uint32_t u32;
typedef uint64_t u64;

enum { FIELDS = 8, MAX_DIGITS = 9, CUSTOMERS = 262144, FIRST_YEAR = 2000 };
#define BAD 0xffffffffu

// Memory: one growing block. Each file gets a new module, so only the last piece is ever returned.
extern u8 __heap_base;
static u32 heap;
API("blood_alloc") u32 alloc(u32 bytes, u32 align) {
  if (!heap) heap = (u32)&__heap_base;
  u32 at = (heap + align - 1) & ~(align - 1);
  u32 end = at + bytes, have = __builtin_wasm_memory_size(0) * 65536u;
  if (end > have && __builtin_wasm_memory_grow(0, (end - have + 65535) / 65536) == (u32)-1) return 0;
  heap = end;
  return at;
}
API("blood_free") void release(u32 at, u32 bytes) { if (at + bytes == heap) heap = at; }

static u32 whole(const u8 *t, u32 len) {
  if (len == 0 || len > MAX_DIGITS) return BAD;
  u32 n = 0;
  for (u32 i = 0; i < len; i++) {
    if (t[i] < '0' || t[i] > '9') return BAD;
    n = n * 10 + (t[i] - '0');
  }
  return n;
}
static u32 cents(const u8 *t, u32 len) {
  if (len < 4 || len > MAX_DIGITS + 1 || t[len - 3] != '.') return BAD;
  u32 units = whole(t, len - 3), rest = whole(t + len - 2, 2);
  return units == BAD || rest == BAD ? BAD : units * 100 + rest;
}
static u32 date(const u8 *t, u32 len) {
  if (len != 10 || t[4] != '-' || t[7] != '-') return BAD;
  u32 y = whole(t, 4), m = whole(t + 5, 2), d = whole(t + 8, 2);
  if (y == BAD || m == BAD || d == BAD) return BAD;
  if (y < FIRST_YEAR || y >= FIRST_YEAR + 50 || m < 1 || m > 12 || d < 1 || d > 31) return BAD;
  return y * 10000 + m * 100 + d;
}
static u32 month_of(u32 day) { return (day / 10000 - FIRST_YEAR) * 12 + day / 100 % 100 - 1; }

static u32 hash(const u8 *t, u32 len) {
  u32 h = 0x811c9dc5u;
  for (u32 i = 0; i < len; i++) h = (h ^ t[i]) * 0x01000193u;
  return h ^ (h >> 15);
}
static int same(const u8 *a, const u8 *b, u32 len) {
  for (u32 i = 0; i < len; i++) if (a[i] != b[i]) return 0;
  return 1;
}
static u32 intern(const u8 *data, u32 lo, u32 hi, IN(u32, names), u32 *table, u32 slots, u32 *count) {
  u32 len = hi - lo, slot = hash(data + lo, len) & (slots - 1);
  while (table[slot]) {
    u32 id = table[slot] - 1, from = names[id * 2], to = names[id * 2 + 1];
    if (to - from == len && same(data + lo, data + from, len)) return id;
    slot = (slot + 1) & (slots - 1);
  }
  u32 next = *count * 2;
  if (next >= names_len) return BAD;
  names[next] = lo;
  names[next + 1] = hi;
  table[slot] = ++*count;
  return *count - 1;
}

API("sales_count_lines") u32 count_lines(IN(const u8, data)) {
  u32 n = 1;
  for (u32 i = 0; i < data_len; i++) n += data[i] == '\n';
  return n;
}

API("sales_open") int open(IN(u8, data), IN(u32, orders), IN(u32, days), IN(u32, states), IN(u32, customers),
                            IN(u32, categories), IN(u32, products), IN(u32, units), IN(u32, prices),
                            IN(u32, state_names), IN(u32, category_names), IN(u32, product_names),
                            IN(u32, customer_names), IN(u32, state_table), IN(u32, category_table), IN(u32, product_table),
                            IN(u32, customer_table), IN(u32, progress), u32 until) {
  u32 state_count = progress[3], category_count = progress[4], product_count = progress[5], customer_count = progress[6];
  u32 lo[FIELDS] = {0}, hi[FIELDS] = {0};
  u32 size = data_len, pos = progress[0], row = progress[1], skipped = progress[2];
  u32 stop = size < until ? size : until;
  int header = pos == 0;
  while (pos < stop) {
    u32 field = 0, row_start = pos;
    int ended = 0;
    while (!ended) {
      u32 from = pos, to = pos;
      if (pos < size && data[pos] == '"') {
        from = to = ++pos;
        while (pos < size) {
          u8 c = data[pos];
          if (c == '"') {
            pos++;
            if (!(pos < size && data[pos] == '"')) break;
          }
          if (to != pos) data[to] = c;
          to++, pos++;
        }
        while (pos < size && data[pos] != ',' && data[pos] != '\n') pos++;
      } else {
        while (pos < size && data[pos] != ',' && data[pos] != '\n') pos++;
        to = pos;
        if (to > from && data[to - 1] == '\r' && (pos == size || data[pos] == '\n')) to--;
      }
      if (field < FIELDS) lo[field] = from, hi[field] = to;
      field++;
      ended = pos >= size || data[pos] == '\n';
      pos++;
    }
    if (header) { header = 0; continue; }
    if (field == 1 && hi[0] == lo[0] && data[row_start] != '"') continue;
    if (field != FIELDS) { skipped++; continue; }
#define FIELD(i) data + lo[i], hi[i] - lo[i]
    u32 order = whole(FIELD(0)), day = date(FIELD(1)), count = whole(FIELD(6)), price = cents(FIELD(7));
    if (order == BAD || day == BAD || count == BAD || price == BAD) { skipped++; continue; }
#define INTERN(i, name) intern(data, lo[i], hi[i], name##_names, name##_names_len, name##_table, name##_table_len, &name##_count)
    u32 state = INTERN(2, state), customer = INTERN(3, customer), category = INTERN(4, category), product = INTERN(5, product);
    if (state == BAD || customer == BAD || category == BAD || product == BAD) { skipped++; continue; }
    orders[row] = order, days[row] = day, states[row] = state, customers[row] = customer;
    categories[row] = category, products[row] = product, units[row] = count, prices[row] = price;
    row++;
  }
  if (pos > size) pos = size;
  progress[0] = pos, progress[1] = row, progress[2] = skipped;
  progress[3] = state_count, progress[4] = category_count, progress[5] = product_count, progress[6] = customer_count;
  return pos < size;
}

static u8 lower(u8 c, u8 before) {
  if (c >= 'A' && c <= 'Z') return c + 32;
  if (before == 0xc3 && c >= 0x80 && c <= 0x9e && c != 0x97) return c + 32;
  return c;
}
static int contains(const u8 *text, u32 len, const u8 *wanted, u32 n) {
  if (n > len) return 0;
  for (u32 start = 0; start + n <= len; start++) {
    u32 i = 0;
    while (i < n && lower(text[start + i], start + i ? text[start + i - 1] : 0) == wanted[i]) i++;
    if (i == n) return 1;
  }
  return 0;
}

API("sales_query") u32 query(IN(const u8, data), IN(const u32, days), IN(const u32, states), IN(const u32, customers),
                             IN(const u32, categories), IN(const u32, products), IN(const u32, units),
                             IN(const u32, prices), IN(const u32, customer_names), u32 state, u32 category,
                             IN(const u8, wanted), IN(u64, totals), IN(u64, by_month), IN(u64, by_state),
                             IN(u64, by_category), IN(u64, by_product), IN(u32, top), IN(u64, top_value)) {
  static u8 chosen[CUSTOMERS];
  for (u32 i = 0; i < customer_names_len / 2; i++)
    chosen[i] = !wanted_len || contains(data + customer_names[i * 2], customer_names[i * 2 + 1] - customer_names[i * 2], wanted, wanted_len);
  u32 filled = 0;
  for (u32 row = 0; row < days_len; row++) {
    if (state != BAD && states[row] != state) continue;
    if (category != BAD && categories[row] != category) continue;
    if (!chosen[customers[row]]) continue;
    u64 value = (u64)units[row] * prices[row];
    totals[0]++, totals[1] += units[row], totals[2] += value;
    by_month[month_of(days[row])] += value;
    by_state[states[row]] += value;
    by_category[categories[row]] += value;
    by_product[products[row]] += value;
    if (filled == top_len && (!filled || value <= top_value[filled - 1])) continue;
    u32 at = filled < top_len ? filled : filled - 1;
    for (; at > 0 && top_value[at - 1] < value; at--) top[at] = top[at - 1], top_value[at] = top_value[at - 1];
    top[at] = row, top_value[at] = value;
    if (filled < top_len) filled++;
  }
  return filled;
}
