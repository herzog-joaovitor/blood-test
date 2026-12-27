//! A small shop: stock, payments, discounts, shipping and refunds. Money is in whole cents.

pub mod bank;
pub mod shop;

/// `loom` swaps in its own lock, so that it can try every order in which two threads can take it.
mod sync {
    #[cfg(loom)]
    pub use loom::sync::Mutex;
    #[cfg(not(loom))]
    pub use std::sync::Mutex;
}
