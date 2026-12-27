/**
 * The mistakes from docs/bugs.md, as replacements in each version of the shop.
 * A `why` instead of replacements means the mistake can't be made in that language.
 */
export type Language = 'blood' | 'rust' | 'typescript'
export const languages: Language[] = ['blood', 'rust', 'typescript']

export interface Bug {
  id: string
  number: number
  title: string
  cwe: number
  in: Record<Language, { file: string; replace: [from: string, to: string][] } | { why: string }>
}

const blood = (...replace: [string, string][]) => ({ file: 'src/shop.blood', replace })
const rust = (...replace: [string, string][]) => ({ file: 'src/shop.rs', replace })
const typescript = (...replace: [string, string][]) => ({ file: 'src/shop.ts', replace })

export const bugs: Bug[] = [
  {
    id: 'last-item',
    number: 1,
    title: 'Two people buy the last item',
    cwe: 367,
    in: {
      blood: blood(
        [
          `/// Takes one item, or fails if there is none left.
fn take(shop: std.sync.Mutex<Shop>, line: Line) fails { ShopError } {
    let taken = shop.with { mut s =>
        let left = s.stock.get(line.product) ?? 0
        if left < line.quantity { false } else {
            s.stock.insert(line.product, left - line.quantity)
            true
        }
    }
    if !taken { fail .OutOfStock }
}

fn put_back(shop: std.sync.Mutex<Shop>, line: Line) {
    shop.with { mut s => s.stock.insert(line.product, (s.stock.get(line.product) ?? 0) + line.quantity) }
}

/// Takes everything in the cart, or nothing.
fn take_all(shop: std.sync.Mutex<Shop>, lines: [Line]) fails { ShopError } {
    for i in 0..lines.len() {
        try { take(shop, lines[i])? } catch {
            e => {
                for line in lines[0..i] { put_back(shop, line) }
                fail e
            }
        }
    }
}`,
          `fn take(shop: std.sync.Mutex<Shop>, line: Line) {
    shop.with { mut s => s.stock.insert(line.product, (s.stock.get(line.product) ?? 0) - line.quantity) }
}

/// Fails if something in the cart is out of stock.
fn check_all(shop: std.sync.Mutex<Shop>, lines: [Line]) fails { ShopError } {
    for line in lines { if in_stock(shop, line.product) < line.quantity { fail .OutOfStock } }
}`,
        ],
        [
          `    take_all(shop, cart.lines)?
    try { pay(order, cents)? } catch {
        e => {
            for line in cart.lines { put_back(shop, line) }
            fail e
        }
    }`,
          `    check_all(shop, cart.lines)?
    pay(order, cents)?
    for line in cart.lines { take(shop, line) }`,
        ],
      ),
      rust: rust(
        [
          `    /// Takes one line from the stock, or fails if there isn't enough.
    fn take(&self, line: Line) -> Result<(), ShopError> {
        let mut state = self.state.lock().unwrap();
        let left = state.stock.get(&line.product).copied().unwrap_or(0);
        if left < line.quantity {
            return Err(ShopError::OutOfStock);
        }
        state.stock.insert(line.product, left - line.quantity);
        Ok(())
    }

    fn put_back(&self, line: Line) {
        *self.state.lock().unwrap().stock.entry(line.product).or_insert(0) += line.quantity;
    }

    /// Takes everything in the cart, or nothing.
    fn take_all(&self, lines: &[Line]) -> Result<(), ShopError> {
        for (i, &line) in lines.iter().enumerate() {
            if let Err(error) = self.take(line) {
                for &taken in &lines[..i] {
                    self.put_back(taken);
                }
                return Err(error);
            }
        }
        Ok(())
    }`,
          `    fn take(&self, line: Line) {
        *self.state.lock().unwrap().stock.entry(line.product).or_insert(0) -= line.quantity;
    }

    /// Fails if something in the cart is out of stock.
    fn check_all(&self, lines: &[Line]) -> Result<(), ShopError> {
        for line in lines {
            if self.in_stock(line.product) < line.quantity {
                return Err(ShopError::OutOfStock);
            }
        }
        Ok(())
    }`,
        ],
        [
          `        self.take_all(&cart.lines)?;
        if let Err(error) = pay(bank, order, cents) {
            for &line in &cart.lines {
                self.put_back(line);
            }
            return Err(error.into());
        }`,
          `        self.check_all(&cart.lines)?;
        pay(bank, order, cents)?;
        for &line in &cart.lines {
            self.take(line);
        }`,
        ],
      ),
      typescript: typescript(
        [
          `  /** Takes one line from the stock, or fails if there isn't enough. */
  #take(line: Line): void {
    const left = this.inStock(line.product)
    if (left < line.quantity) throw new ShopError('out of stock')
    this.#stock.set(line.product, left - line.quantity)
  }

  #putBack(line: Line): void {
    this.#stock.set(line.product, this.inStock(line.product) + line.quantity)
  }

  /** Takes everything in the cart, or nothing. */
  #takeAll(lines: readonly Line[]): void {
    const taken: Line[] = []
    try {
      for (const line of lines) {
        this.#take(line)
        taken.push(line)
      }
    } catch (error) {
      for (const line of taken) this.#putBack(line)
      throw error
    }
  }`,
          `  #take(line: Line): void {
    this.#stock.set(line.product, this.inStock(line.product) - line.quantity)
  }

  /** Fails if something in the cart is out of stock. */
  #checkAll(lines: readonly Line[]): void {
    for (const line of lines) {
      if (this.inStock(line.product) < line.quantity) throw new ShopError('out of stock')
    }
  }`,
        ],
        [
          `    this.#takeAll(cart.lines)
    try {
      await pay(this.#bank, order, cents)
    } catch (error) {
      for (const line of cart.lines) this.#putBack(line)
      throw error
    }`,
          `    this.#checkAll(cart.lines)
    await pay(this.#bank, order, cents)
    for (const line of cart.lines) this.#take(line)`,
        ],
      ),
    },
  },
  {
    id: 'two-cores',
    number: 2,
    title: 'Two processor cores sell the last item at once',
    cwe: 362,
    in: {
      blood: blood([
        `    let taken = shop.with { mut s =>
        let left = s.stock.get(line.product) ?? 0
        if left < line.quantity { false } else {
            s.stock.insert(line.product, left - line.quantity)
            true
        }
    }
    if !taken { fail .OutOfStock }`,
        `    let left = in_stock(shop, line.product)
    if left < line.quantity { fail .OutOfStock }
    shop.with { mut s => s.stock.insert(line.product, left - line.quantity) }`,
      ]),
      rust: rust([
        `        let mut state = self.state.lock().unwrap();
        let left = state.stock.get(&line.product).copied().unwrap_or(0);
        if left < line.quantity {
            return Err(ShopError::OutOfStock);
        }
        state.stock.insert(line.product, left - line.quantity);`,
        `        let left = self.in_stock(line.product);
        if left < line.quantity {
            return Err(ShopError::OutOfStock);
        }
        self.state.lock().unwrap().stock.insert(line.product, left - line.quantity);`,
      ]),
      typescript: {
        why: 'JavaScript runs this code on one core, so nothing can come between the two steps.',
      },
    },
  },
  {
    id: 'paid-twice',
    number: 3,
    title: 'A payment is retried and charged twice',
    cwe: 837,
    in: {
      blood: blood(['let key = order\n', 'let key = order * 10 + attempt\n']),
      rust: rust(['let key = order;', 'let key = order * 10 + attempt;']),
      typescript: typescript(['const key = order\n', 'const key = order * 10 + attempt\n']),
    },
  },
  {
    id: 'failed-refund',
    number: 4,
    title: 'A refund fails and nobody notices',
    cwe: 252,
    in: {
      blood: blood(['Bank.refund(order, cents)?', 'Bank.refund(order, cents)']),
      rust: rust(['bank.refund(order, cents)?;', 'bank.refund(order, cents);']),
      typescript: typescript([
        'await this.#bank.refund(order, cents)',
        'this.#bank.refund(order, cents)',
      ]),
    },
  },
  {
    id: 'big-discount',
    number: 5,
    title: 'A discount takes the total below zero',
    cwe: 191,
    in: {
      blood: blood(['    full - std.num.min<u64>(discount, full)', '    full - discount']),
      rust: rust(['full - discount.min(full)', 'full - discount']),
      typescript: typescript(['full - Math.min(discount, full)', 'full - discount']),
    },
  },
  {
    id: 'new-status',
    number: 6,
    title: 'A new payment status is forgotten',
    cwe: 478,
    in: {
      blood: blood([
        'enum Status { Pending, Paid, Refunded }',
        'enum Status { Pending, Paid, Refunded, Disputed }',
      ]),
      rust: rust(['    Paid,\n    Refunded,\n', '    Paid,\n    Refunded,\n    Disputed,\n']),
      typescript: typescript([`'paid' | 'refunded'`, `'paid' | 'refunded' | 'disputed'`]),
    },
  },
  {
    id: 'missing-product',
    number: 7,
    title: 'A product that no longer exists is used',
    cwe: 476,
    in: {
      blood: blood(['prices.get(product) ?? fail .UnknownProduct', 'prices.get(product)']),
      rust: rust([
        '*prices.get(&product).ok_or(ShopError::UnknownProduct)?',
        'prices.get(&product)',
      ]),
      typescript: typescript([
        `  if (cents === undefined) throw new ShopError('unknown product')\n`,
        '',
      ]),
    },
  },
  {
    id: 'past-the-end',
    number: 8,
    title: 'A loop reads past the end of the cart',
    cwe: 125,
    in: {
      blood: blood([
        'for line in lines { sum += line.quantity * line.cents }',
        'for i in 0..=lines.len() { sum += lines[i].quantity * lines[i].cents }',
      ]),
      rust: rust([
        `for line in lines {
        sum += line.quantity * line.cents;`,
        `for i in 0..=lines.len() {
        sum += lines[i].quantity * lines[i].cents;`,
      ]),
      typescript: typescript([
        'for (const line of lines) sum += line.quantity * line.cents',
        'for (let i = 0; i <= lines.length; i++) sum += lines[i].quantity * lines[i].cents',
      ]),
    },
  },
  {
    id: 'swapped',
    number: 9,
    title: 'Order number and amount are swapped',
    cwe: 683,
    in: {
      blood: blood(['Bank.refund(order, cents)', 'Bank.refund(cents, order)']),
      rust: rust(['bank.refund(order, cents)', 'bank.refund(cents, order)']),
      typescript: typescript([
        'this.#bank.refund(order, cents)',
        'this.#bank.refund(cents, order)',
      ]),
    },
  },
  {
    id: 'open-session',
    number: 10,
    title: 'A payment session stays open after an error',
    cwe: 772,
    in: {
      blood: blood(
        ['    defer Bank.close(move session)\n', ''],
        [
          'try { return Bank.charge(session, order, key, cents)? } catch {',
          `try {
            Bank.charge(session, order, key, cents)?
            break
        } catch {`,
        ],
        [
          `            e => fail e
        }
    }
}

/// Sells the cart and`,
          `            e => fail e
        }
    }
    Bank.close(move session)
}

/// Sells the cart and`,
        ],
      ),
      rust: { why: 'The session closes itself when the function ends, whichever way it ends.' },
      typescript: typescript(
        ['  const session = bank.open()\n  try {\n', '  const session = bank.open()\n  {\n'],
        [
          'return await bank.charge(session, order, key, cents)',
          `await bank.charge(session, order, key, cents)
        bank.close(session)
        return`,
        ],
        ['  } finally {\n    bank.close(session)\n  }\n', '  }\n'],
      ),
    },
  },
  {
    id: 'exact-limit',
    number: 11,
    title: 'Free shipping misses the exact limit',
    cwe: 193,
    in: {
      blood: blood(['cents >= FREE_SHIPPING_FROM', 'cents > FREE_SHIPPING_FROM']),
      rust: rust(['cents >= FREE_SHIPPING_FROM', 'cents > FREE_SHIPPING_FROM']),
      typescript: typescript(['cents >= FREE_SHIPPING_FROM', 'cents > FREE_SHIPPING_FROM']),
    },
  },
  {
    id: 'lost-cent',
    number: 12,
    title: 'A split refund loses a cent',
    cwe: 682,
    in: {
      blood: blood([
        'for i in 0..parts { shares.push(cents / parts + if i < cents % parts { 1 } else { 0 }) }',
        'for _ in 0..parts { shares.push(cents / parts) }',
      ]),
      rust: rust([
        '(0..parts).map(|i| cents / parts + u64::from(i < cents % parts)).collect()',
        '(0..parts).map(|_| cents / parts).collect()',
      ]),
      typescript: typescript([
        '(_, i) => Math.floor(cents / parts) + (i < cents % parts ? 1 : 0)',
        '() => Math.floor(cents / parts)',
      ]),
    },
  },
  {
    id: 'after-paying',
    number: 13,
    title: 'A cart is changed after it was paid for',
    cwe: 672,
    in: {
      blood: blood([
        `    cart.lines.push(extra)
    let cents = buy(shop, order, move cart, 0)?`,
        `    let cents = buy(shop, order, move cart, 0)?
    cart.lines.push(extra)`,
      ]),
      rust: rust([
        `        cart.lines.push(extra);
        let cents = self.buy(bank, order, cart, 0)?;`,
        `        let cents = self.buy(bank, order, cart, 0)?;
        cart.lines.push(extra);`,
      ]),
      typescript: typescript([
        `    cart.lines.push(extra)
    const cents = await this.buy(order, cart, 0)`,
        `    const cents = await this.buy(order, cart, 0)
    cart.lines.push(extra)`,
      ]),
    },
  },
]
