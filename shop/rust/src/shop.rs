//! The shop's rules.

use crate::bank::{Bank, BankError};
use crate::sync::Mutex;
use std::collections::HashMap;

pub const FREE_SHIPPING_FROM: u64 = 20_000;
const PAYMENT_ATTEMPTS: u64 = 3;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Line {
    pub product: u64,
    pub quantity: u64,
    pub cents: u64,
}

#[derive(Debug)]
pub struct Cart {
    pub lines: Vec<Line>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Status {
    Pending,
    Paid,
    Refunded,
}

#[derive(Debug)]
pub struct Order {
    pub status: Status,
    pub cents: u64,
    pub lines: Vec<Line>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ShopError {
    UnknownProduct,
    UnknownOrder,
    OutOfStock,
    Bank(BankError),
}

impl From<BankError> for ShopError {
    fn from(error: BankError) -> Self {
        ShopError::Bank(error)
    }
}

/// Makes a cart line from the price list.
pub fn line_for(prices: &HashMap<u64, u64>, product: u64, quantity: u64) -> Result<Line, ShopError> {
    let cents = *prices.get(&product).ok_or(ShopError::UnknownProduct)?;
    Ok(Line { product, quantity, cents })
}

pub fn subtotal(lines: &[Line]) -> u64 {
    let mut sum = 0;
    for line in lines {
        sum += line.quantity * line.cents;
    }
    sum
}

/// What the customer pays. A discount never takes it below zero.
pub fn total(lines: &[Line], discount: u64) -> u64 {
    let full = subtotal(lines);
    full - discount.min(full)
}

pub fn ships_free(cents: u64) -> bool {
    cents >= FREE_SHIPPING_FROM
}

pub fn can_ship(status: Status) -> bool {
    match status {
        Status::Paid => true,
        Status::Pending => false,
        Status::Refunded => false,
    }
}

/// Splits a refund between several cards. The first ones take the cents that don't divide.
pub fn split_refund(cents: u64, parts: u64) -> Vec<u64> {
    (0..parts).map(|i| cents / parts + u64::from(i < cents % parts)).collect()
}

/// Charges the order, trying again if the bank doesn't answer in time.
fn pay(bank: &impl Bank, order: u64, cents: u64) -> Result<(), BankError> {
    let session = bank.open();
    let mut attempt = 1;
    loop {
        // The key tells the bank that a second attempt is for the same payment.
        let key = order;
        match bank.charge(&session, order, key, cents) {
            Err(BankError::Timeout) if attempt < PAYMENT_ATTEMPTS => attempt += 1,
            answer => return answer,
        }
    }
}

#[derive(Default)]
struct State {
    stock: HashMap<u64, u64>,
    orders: HashMap<u64, Order>,
}

/// Holds the stock and the orders. Several customers can use it at the same time.
pub struct Shop {
    state: Mutex<State>,
}

impl Shop {
    pub fn new(stock: HashMap<u64, u64>) -> Self {
        Shop { state: Mutex::new(State { stock, ..State::default() }) }
    }

    pub fn in_stock(&self, product: u64) -> u64 {
        self.state.lock().unwrap().stock.get(&product).copied().unwrap_or(0)
    }

    pub fn status(&self, order: u64) -> Result<Status, ShopError> {
        let state = self.state.lock().unwrap();
        Ok(state.orders.get(&order).ok_or(ShopError::UnknownOrder)?.status)
    }

    /// Takes one line from the stock, or fails if there isn't enough.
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
    }

    /// Sells the cart and returns what was charged. Nothing leaves the stock if the payment fails.
    pub fn buy(&self, bank: &impl Bank, order: u64, cart: Cart, discount: u64) -> Result<u64, ShopError> {
        let cents = total(&cart.lines, discount);
        self.take_all(&cart.lines)?;
        if let Err(error) = pay(bank, order, cents) {
            for &line in &cart.lines {
                self.put_back(line);
            }
            return Err(error.into());
        }
        let paid = Order { status: Status::Paid, cents, lines: cart.lines };
        self.state.lock().unwrap().orders.insert(order, paid);
        Ok(cents)
    }

    /// Sells a cart together with an item picked up at the till.
    pub fn buy_with_extra(&self, bank: &impl Bank, order: u64, mut cart: Cart, extra: Line) -> Result<u64, ShopError> {
        cart.lines.push(extra);
        let cents = self.buy(bank, order, cart, 0)?;
        Ok(cents)
    }

    /// Gives the money back and records it.
    pub fn refund(&self, bank: &impl Bank, order: u64) -> Result<(), ShopError> {
        let cents = self.state.lock().unwrap().orders.get(&order).ok_or(ShopError::UnknownOrder)?.cents;
        bank.refund(order, cents)?;
        if let Some(found) = self.state.lock().unwrap().orders.get_mut(&order) {
            found.status = Status::Refunded;
        }
        Ok(())
    }
}
